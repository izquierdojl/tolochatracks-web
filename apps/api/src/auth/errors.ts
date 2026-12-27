import { AppError } from "../errors.ts";

export const unauthenticated = () =>
  new AppError(401, "UNAUTHENTICATED", "Tienes que iniciar sesión");

export const forbidden = () => new AppError(403, "FORBIDDEN", "No tienes permiso para hacer esto");

export function tooManyAttempts(retryAfterSeconds: number): AppError {
  const minutes = Math.ceil(retryAfterSeconds / 60);
  return new AppError(
    429,
    "TOO_MANY_ATTEMPTS",
    `Demasiados intentos fallidos. Vuelve a intentarlo en ${minutes} ${minutes === 1 ? "minuto" : "minutos"}`,
    [],
    { "Retry-After": String(retryAfterSeconds) },
  );
}
