// Lo que necesitan los archivos que genera la aplicación.
import { createHash } from "node:crypto";
import { type Activity, millis, type TrackPoint } from "../calculations/types.ts";

/** Puntos de cada bloque: entre bloques se atiende a los demás. */
export const BLOCK_POINTS = 5000;

export interface ExportedRoute {
  /** El de la app, si lo tiene. */
  appId: string | null;
  name: string | null;
  notes: string | null;
  tags: string[];
  activity: Activity;
  /** Microsegundos. */
  start: number;
  end: number;
  activeTimeMs: number;
  /** Todos los guardados, sin filtrar. */
  points: TrackPoint[];
}

/** ISO 8601 en UTC, sin perder los microsegundos. */
export function isoInstant(micros: number): string {
  const ms = Math.floor(micros / 1000);
  const rest = micros - ms * 1000;
  const text = new Date(ms).toISOString();
  return rest ? `${text.slice(0, -1)}${String(rest).padStart(3, "0")}Z` : text;
}

/**
 * El de la app o, si no tiene, uno que depende solo del recorrido y es el mismo
 * en cualquier instalación.
 */
export function routeIdentifier({ appId, points }: Pick<ExportedRoute, "appId" | "points">) {
  if (appId !== null) return appId;
  const extremes = [points[0]!, points[points.length - 1]!];
  const text = extremes.map((p) => `${millis(p.time)},${p.lat},${p.lon}`).join(";");
  return `web-${createHash("sha256").update(text).digest("hex").slice(0, 16)}`;
}
