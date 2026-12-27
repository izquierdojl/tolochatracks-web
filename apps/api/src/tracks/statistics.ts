// Cifras de una ruta guardada, calculadas a partir de su trazado.
import { calculate } from "../calculations/statistics.ts";
import type { SplitConfig } from "../calculations/splits.ts";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import { loadFile } from "../imports/files.ts";
import { decodeTrace } from "./trace.ts";

/** Siempre por identificador y cuenta: una ruta ajena no existe. */
export async function routeStatistics(
  db: Database,
  accountId: number,
  id: number,
  config: SplitConfig,
) {
  const route = await db
    .selectFrom("rutas")
    .select(["id", "nombre", "actividad", "inicio", "fin", "trazado_id", "tiempo_activo_ms"])
    .where("id", "=", id)
    .where("cuenta_id", "=", accountId)
    .executeTakeFirst();
  if (!route) throw new AppError(404, "NOT_FOUND", "La ruta no existe");

  const trace = decodeTrace(await loadFile(db, accountId, route.trazado_id));
  const activity = route.actividad;
  const statistics = calculate(
    { ...trace, activity, activeTime: route.tiempo_activo_ms * 1000 },
    config,
  );
  return { route, ...statistics };
}
