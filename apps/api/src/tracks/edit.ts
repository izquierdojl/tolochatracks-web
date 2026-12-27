// Cambio de los datos que añade la persona y corrección de la actividad.
import type { Activity } from "../calculations/types.ts";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import { routeTags, setRouteTags } from "../tags/tags.ts";
import { activityColumns, type Derived, derive } from "./derived.ts";
import { withAccountLock } from "./lock.ts";
import { routeNotFound, visibleRoutes } from "./scope.ts";
import { loadRoute, loadTrace } from "./statistics.ts";

export interface Changes {
  nombre?: string | undefined;
  notas?: string | undefined;
  actividad?: Activity | undefined;
  /** La lista completa que debe quedar. */
  etiquetas?: string[] | undefined;
}

const ATTEMPTS = 3;

/** Las cifras con la nueva actividad, o nada si la ruta ya la tiene. */
async function recalculate(db: Database, accountId: number, id: number, activity: Activity) {
  // Una misma foto de la ruta y su trazado, sin bloquear a nadie.
  const { route, trace } = await db
    .transaction()
    .setIsolationLevel("repeatable read")
    .execute(async (trx) => {
      const route = await loadRoute(trx, accountId, id);
      const same = route.actividad === activity;
      return { route, trace: same ? undefined : await loadTrace(trx, accountId, route) };
    });
  if (!trace) return undefined;
  const derived = derive({ ...trace, activity, activeTime: route.tiempo_activo_ms * 1000 });
  return { traceId: route.trazado_id, derived };
}

async function save(
  trx: Database,
  accountId: number,
  id: number,
  changes: Changes,
  computed: { traceId: number; derived: Derived } | undefined,
) {
  const current = await visibleRoutes(trx, accountId)
    .select(["actividad", "trazado_id"])
    .where("rutas.id", "=", id)
    .executeTakeFirst();
  if (!current) throw routeNotFound();

  const { nombre, notas, actividad, etiquetas } = changes;
  const corrected = actividad !== undefined && actividad !== current.actividad;
  // Las cifras no sirven si mientras tanto han cambiado los puntos o la actividad.
  if (corrected && computed?.traceId !== current.trazado_id) return undefined;

  const values = {
    ...(nombre === undefined ? {} : { nombre: nombre || null }),
    ...(notas === undefined ? {} : { notas: notas || null }),
    ...(corrected
      ? { ...activityColumns(actividad, computed!.derived), actividad_corregida: true }
      : {}),
  };
  if (Object.keys(values).length) {
    await trx
      .updateTable("rutas")
      .set(values)
      .where("id", "=", id)
      .where("cuenta_id", "=", accountId)
      .execute();
  }
  if (etiquetas !== undefined) await setRouteTags(trx, accountId, id, etiquetas);

  const saved = await visibleRoutes(trx, accountId)
    .select(["rutas.id", "nombre", "notas", "actividad"])
    .where("rutas.id", "=", id)
    .executeTakeFirstOrThrow();
  return { ...saved, etiquetas: await routeTags(trx, accountId, id) };
}

export async function editRoute(db: Database, accountId: number, id: number, changes: Changes) {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    // Fuera de la transacción: una ruta enorme puede tardar segundos.
    const computed =
      changes.actividad === undefined
        ? undefined
        : await recalculate(db, accountId, id, changes.actividad);
    const saved = await withAccountLock(db, accountId, (trx) =>
      save(trx, accountId, id, changes, computed),
    );
    if (saved) return saved;
  }
  throw new AppError(
    409,
    "ROUTE_CHANGED",
    "La ruta ha cambiado mientras se guardaba. Inténtalo de nuevo",
  );
}
