// Cifras y recorrido de una ruta guardada, calculados a partir de su trazado.
import { calculate } from "../calculations/statistics.ts";
import type { SplitConfig } from "../calculations/splits.ts";
import { validPoints } from "../calculations/summary.ts";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import { loadFile } from "../imports/files.ts";
import { simplifiedPath } from "./path.ts";
import { decodeTrace } from "./trace.ts";

/** Siempre por identificador y cuenta: una ruta ajena no existe. */
export async function loadRoute(db: Database, accountId: number, id: number) {
  const route = await db
    .selectFrom("rutas")
    .select([
      "id",
      "nombre",
      "actividad",
      "origen",
      "app_id",
      "inicio",
      "fin",
      "original_id",
      "trazado_id",
      "tiempo_activo_ms",
    ])
    .where("id", "=", id)
    .where("cuenta_id", "=", accountId)
    .executeTakeFirst();
  if (!route) throw new AppError(404, "NOT_FOUND", "La ruta no existe");
  return route;
}

export type LoadedRoute = Awaited<ReturnType<typeof loadRoute>>;

export const loadTrace = async (db: Database, accountId: number, route: LoadedRoute) =>
  decodeTrace(await loadFile(db, accountId, route.trazado_id));

export async function routeStatistics(
  db: Database,
  accountId: number,
  id: number,
  config: SplitConfig,
) {
  const route = await loadRoute(db, accountId, id);
  const trace = await loadTrace(db, accountId, route);
  const statistics = calculate(
    { ...trace, activity: route.actividad, activeTime: route.tiempo_activo_ms * 1000 },
    config,
  );
  return { route, ...statistics };
}

export async function routePath(db: Database, accountId: number, id: number) {
  const route = await loadRoute(db, accountId, id);
  const trace = await loadTrace(db, accountId, route);
  return simplifiedPath(validPoints(trace.points, route.actividad));
}
