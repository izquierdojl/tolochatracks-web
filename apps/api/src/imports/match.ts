// Cuándo una ruta de un archivo es otra ya guardada en la misma cuenta.
import { haversine } from "../calculations/movement.ts";
import { millis } from "../calculations/types.ts";
import type { Database } from "../db/database.ts";
import type { ImportedRoute } from "./model.ts";

const MARGIN_MS = 1000;
const MARGIN_METERS = 10;

const COLUMNS = [
  "id",
  "origen",
  "nombre",
  "inicio",
  "actividad",
  "distancia",
  "tiempo_activo_ms",
  "original_id",
  "trazado_id",
  "primer_punto_en",
  "ultimo_punto_en",
  "primera_lat",
  "primera_lon",
  "ultima_lat",
  "ultima_lon",
] as const;

const select = (db: Database, accountId: number) =>
  db.selectFrom("rutas").select(COLUMNS).where("cuenta_id", "=", accountId);

export type StoredRoute = Awaited<ReturnType<typeof findRoute>> & object;

export const findRoute = (db: Database, accountId: number, id: number) =>
  select(db, accountId).where("id", "=", id).executeTakeFirst();

export const findByAppId = (db: Database, accountId: number, appId: string) =>
  select(db, accountId).where("app_id", "=", appId).executeTakeFirst();

/** Primer y último punto, sin filtros de calidad. */
export function extremes(route: ImportedRoute) {
  const first = route.points[0]!;
  const last = route.points[route.points.length - 1]!;
  return { first, last, firstAt: millis(first.time), lastAt: millis(last.time) };
}

export function sameExtremes(stored: StoredRoute, route: ImportedRoute): boolean {
  const { first, last, firstAt, lastAt } = extremes(route);
  return (
    Math.abs(stored.primer_punto_en.getTime() - firstAt) <= MARGIN_MS &&
    Math.abs(stored.ultimo_punto_en.getTime() - lastAt) <= MARGIN_MS &&
    haversine({ lat: stored.primera_lat, lon: stored.primera_lon }, first) <= MARGIN_METERS &&
    haversine({ lat: stored.ultima_lat, lon: stored.ultima_lon }, last) <= MARGIN_METERS
  );
}

/** La de menor identificador con los mismos extremos. */
export async function findByExtremes(
  db: Database,
  accountId: number,
  route: ImportedRoute,
  origin?: "gpx",
): Promise<StoredRoute | undefined> {
  const { firstAt } = extremes(route);
  let query = select(db, accountId)
    .where("primer_punto_en", ">=", new Date(firstAt - MARGIN_MS))
    .where("primer_punto_en", "<=", new Date(firstAt + MARGIN_MS))
    .orderBy("id");
  if (origin) query = query.where("origen", "=", origin);
  return (await query.execute()).find((stored) => sameExtremes(stored, route));
}
