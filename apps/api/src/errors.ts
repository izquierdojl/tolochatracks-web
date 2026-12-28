import type { ErrorRequestHandler, RequestHandler } from "express";
import { z } from "zod";
import type { Logger } from "./logger.ts";

export const errorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.array(z.object({ field: z.string(), message: z.string() })),
  }),
});

export type ErrorBody = z.infer<typeof errorSchema>;
export type ErrorDetail = ErrorBody["error"]["details"][number];

export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: ErrorDetail[];
  readonly headers: Record<string, string>;

  constructor(
    status: number,
    code: string,
    message: string,
    details: ErrorDetail[] = [],
    headers: Record<string, string> = {},
  ) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = details;
    this.headers = headers;
  }
}

export const notFound: RequestHandler = () => {
  throw new AppError(404, "NOT_FOUND", "Recurso no encontrado");
};

/** Errores que lanza el lector del cuerpo de Express, identificados por `type`. */
function fromBodyParser(error: unknown): AppError | undefined {
  const { type, status } = (error ?? {}) as { type?: unknown; status?: unknown };
  if (type === "entity.parse.failed") {
    return new AppError(400, "INVALID_JSON", "El cuerpo de la petición no es un JSON válido");
  }
  if (type === "entity.too.large") {
    return new AppError(413, "PAYLOAD_TOO_LARGE", "El cuerpo de la petición es demasiado grande");
  }
  if (typeof type === "string" && typeof status === "number" && status >= 400 && status < 500) {
    return new AppError(status, "BAD_REQUEST", "La petición no se puede procesar");
  }
  return undefined;
}

/** El enrutador de Express lanza un `URIError` con estado 400 ante `%ZZ` y similares. */
function fromRouter(error: unknown): AppError | undefined {
  if (error instanceof URIError && (error as { status?: unknown }).status === 400) {
    return new AppError(400, "BAD_REQUEST", "La dirección de la petición no es válida");
  }
  return undefined;
}

export const internalError = () =>
  new AppError(500, "INTERNAL_ERROR", "Error interno del servidor");

/** Los errores que la aplicación ya sabe explicar, como AppError. */
export function knownAppError(error: unknown): AppError | undefined {
  if (error instanceof AppError) return error;
  return fromBodyParser(error) ?? fromRouter(error);
}

/** Para anotar fallos fuera del controlador: un error inesperado es interno y genérico. */
export const appErrorOf = (error: unknown): AppError => knownAppError(error) ?? internalError();

export function errorHandler(logger: Logger): ErrorRequestHandler {
  return (error: unknown, _req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    const known = knownAppError(error);
    const appError = known ?? internalError();
    if (!known) logger.error("Error inesperado", error);
    const body: ErrorBody = {
      error: { code: appError.code, message: appError.message, details: appError.details },
    };
    res.status(appError.status).set(appError.headers).json(body);
  };
}
