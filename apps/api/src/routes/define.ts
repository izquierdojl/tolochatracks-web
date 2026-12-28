import express, { type Request, type RequestHandler, type Response, type Router } from "express";
import { z } from "zod";
import { forbidden, unauthenticated } from "../auth/errors.ts";
import type { Identity } from "../auth/sessions.ts";
import { isOwnOrigin, isProtectedConnection } from "../auth/transport.ts";
import { AppError, type ErrorDetail } from "../errors.ts";
import { spanishMessages } from "../validation-messages.ts";

export type Method = "get" | "post" | "put" | "patch" | "delete";

/**
 * Quién puede usar una operación: cualquiera; con sesión, aunque deba cambiar la
 * contraseña; con la cuenta en regla; o solo un administrador.
 */
export type Access = "public" | "session" | "account" | "admin";

export interface ResponseSpec {
  description: string;
  schema?: z.ZodType;
  /** Varios, si la respuesta es un archivo que puede ser de más de un tipo. */
  contentType?: string | string[];
}

export interface HeaderSpec {
  description: string;
  required?: boolean;
}

interface Input {
  body: unknown;
  query: unknown;
  params: unknown;
}

interface BaseRoute {
  method: Method;
  /** Relativa a `/api/v1`, con la sintaxis de Express. */
  path: string;
  summary: string;
  body?: z.ZodType;
  /** El cuerpo es un archivo, tal cual, en lugar de un JSON. `limit`, en bytes. */
  rawBody?: { limit: number };
  query?: z.ZodObject;
  params?: z.ZodObject;
  /** Cabeceras admitidas, solo para documentarlas; no se validan. */
  headers?: Record<string, HeaderSpec>;
  responses: Record<number, ResponseSpec>;
  /** Maneja contraseñas o sesiones: exige conexión cifrada y no se guarda en caché. */
  sensitive?: boolean;
}

export type PublicRoute = BaseRoute & {
  access: "public";
  handler: (input: Input, req: Request, res: Response) => void | Promise<void>;
};

export type PrivateRoute = BaseRoute & {
  access: Exclude<Access, "public">;
  handler: (
    input: Input & { identity: Identity },
    req: Request,
    res: Response,
  ) => void | Promise<void>;
  /** Ante cualquier error posterior a la guarda, también al leer el cuerpo. */
  onError?: (error: unknown, identity: Identity, req: Request) => void | Promise<void>;
};

/** Una operación de la API. De esta definición salen la ruta y su documentación. */
export type RouteDefinition = PublicRoute | PrivateRoute;

export interface Guards {
  authenticate: (req: Request) => Promise<Identity | undefined>;
  allowInsecureHttp: boolean;
}

function parse(schema: z.ZodType, value: unknown, origin: string): unknown {
  const result = schema.safeParse(value, { error: spanishMessages });
  if (result.success) return result.data;

  const details: ErrorDetail[] = result.error.issues.map((issue) => ({
    field: issue.path.length ? issue.path.join(".") : origin,
    message: issue.message,
  }));
  throw new AppError(400, "VALIDATION_ERROR", "Los datos enviados no son válidos", details);
}

/** Cifrado, origen, identidad y permiso, en este orden y antes de leer los datos. */
function guard(route: RouteDefinition, guards: Guards): RequestHandler {
  const sensitive = route.access !== "public" || route.sensitive === true;
  return async (req, res, next) => {
    if (sensitive) {
      res.set("Cache-Control", "no-store");
      if (!isProtectedConnection(req, guards.allowInsecureHttp)) {
        throw new AppError(
          403,
          "HTTPS_REQUIRED",
          "Se necesita HTTPS. Configura un proxy con certificado e indícalo en TRUSTED_PROXIES",
        );
      }
    }
    if (route.method !== "get" && !isOwnOrigin(req)) {
      throw new AppError(
        403,
        "ORIGIN_NOT_ALLOWED",
        "La petición viene de otro origen. Si usas un proxy, decláralo en TRUSTED_PROXIES " +
          "y haz que conserve la cabecera Host",
      );
    }
    if (route.access !== "public") {
      const identity = await guards.authenticate(req);
      if (!identity) throw unauthenticated();
      if (route.access !== "session" && identity.account.mustChangePassword) {
        throw new AppError(403, "PASSWORD_CHANGE_REQUIRED", "Antes tienes que cambiar la contraseña");
      }
      if (route.access === "admin" && identity.account.role !== "administrador") throw forbidden();
      res.locals.identity = identity;
    }
    next();
  };
}

export function registerRoutes(router: Router, routes: RouteDefinition[], guards: Guards): void {
  const json = express.json();
  for (const route of routes) {
    // Se lee después de comprobar la identidad, y sin descomprimir.
    const reader = route.rawBody
      ? express.raw({ type: () => true, limit: route.rawBody.limit, inflate: false })
      : json;
    const onError = route.access === "public" ? undefined : route.onError;

    async function notify(error: unknown, req: Request, res: Response): Promise<void> {
      if (!onError) return;
      try {
        await onError(error, res.locals.identity as Identity, req);
      } catch {
        // Un fallo al avisar no debe sustituir al error original.
      }
    }

    const readBody: RequestHandler = (req, res, next) => {
      reader(req, res, (error?: unknown) => {
        if (!error) {
          next();
          return;
        }
        void notify(error, req, res).finally(() => next(error));
      });
    };

    router[route.method](route.path, guard(route, guards), readBody, async (req, res) => {
      try {
        const input = {
          params: route.params ? parse(route.params, req.params, "params") : undefined,
          query: route.query ? parse(route.query, req.query, "query") : undefined,
          body: route.rawBody
            ? Buffer.isBuffer(req.body)
              ? req.body
              : Buffer.alloc(0)
            : route.body
              ? parse(route.body, req.body, "body")
              : undefined,
        };
        if (route.access === "public") await route.handler(input, req, res);
        else
          await route.handler(
            { ...input, identity: res.locals.identity as Identity },
            req,
            res,
          );
      } catch (error) {
        await notify(error, req, res);
        throw error;
      }
    });
  }
}
