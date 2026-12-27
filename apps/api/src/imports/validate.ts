import type { Notice, RejectionCode } from "./model.ts";

export const MAX_DURATION = 90 * 86_400 * 1_000_000;

const MESSAGES: Record<RejectionCode, string> = {
  NEWER_FORMAT:
    "El archivo usa un formato posterior: actualiza TolochaTracks-web para importarlo",
  INVALID_ROUTE: "La ruta no tiene un identificador o una hora de inicio válidos",
  UNFINISHED_ROUTE: "La ruta no está terminada: no tiene hora de fin",
  NO_TIMES: "El recorrido no tiene fechas",
  TOO_FEW_POINTS: "Se necesitan al menos 2 puntos con hora y coordenadas válidas",
  TOO_LONG: "La ruta abarca más de 90 días",
};

export const rejection = (codigo: RejectionCode, mensaje = MESSAGES[codigo]): Notice => ({
  codigo,
  mensaje,
});

/** Límites comunes a JSON y GPX. `instants` son los inicios y finales declarados. */
export function checkPoints(
  total: number,
  withTime: number,
  times: number[],
  instants: number[],
  activeTime: number,
): Notice | undefined {
  if (total > 0 && withTime === 0) return rejection("NO_TIMES");
  if (times.length < 2) return rejection("TOO_FEW_POINTS");
  let first = times[0]!;
  let last = times[times.length - 1]!;
  for (const instant of instants) {
    first = Math.min(first, instant);
    last = Math.max(last, instant);
  }
  if (last - first > MAX_DURATION || activeTime > MAX_DURATION) return rejection("TOO_LONG");
  return undefined;
}
