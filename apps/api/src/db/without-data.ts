import { AppError } from "../errors.ts";

/**
 * Para las escrituras: el error del controlador puede llevar nombres, notas u
 * otros datos de las rutas, y el registro escribe la traza. Solo se conserva el
 * código.
 */
export const withoutData =
  (action: string) =>
  (error: unknown): never => {
    if (error instanceof AppError) throw error;
    const { code } = (error ?? {}) as { code?: unknown };
    throw new Error(`No se pudo ${action} (${typeof code === "string" ? code : "interno"})`);
  };
