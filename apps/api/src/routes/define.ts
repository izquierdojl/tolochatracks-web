import type { Request, Response, Router } from "express";
import { z } from "zod";
import { AppError, type ErrorDetail } from "../errors.ts";
import { spanishMessages } from "../validation-messages.ts";

export type Method = "get" | "post" | "put" | "patch" | "delete";

export interface ResponseSpec {
  description: string;
  schema?: z.ZodType;
  contentType?: string;
}

/** Una operación de la API. De esta definición salen la ruta y su documentación. */
export interface RouteDefinition {
  method: Method;
  /** Relativa a `/api/v1`, con la sintaxis de Express. */
  path: string;
  summary: string;
  body?: z.ZodType;
  query?: z.ZodObject;
  responses: Record<number, ResponseSpec>;
  handler: (
    input: { body: unknown; query: unknown },
    req: Request,
    res: Response,
  ) => void | Promise<void>;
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

export function registerRoutes(router: Router, routes: RouteDefinition[]): void {
  for (const route of routes) {
    router[route.method](route.path, async (req, res) => {
      const input = {
        body: route.body ? parse(route.body, req.body, "body") : undefined,
        query: route.query ? parse(route.query, req.query, "query") : undefined,
      };
      await route.handler(input, req, res);
    });
  }
}
