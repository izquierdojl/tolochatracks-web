// Cambio de los datos que añade la persona y corrección de la actividad.
import type { Actor } from "../activity/client.ts";
import { routeChanges } from "../activity/changes.ts";
import { record } from "../activity/record.ts";
import { timeZoneOf } from "../accessories/common.ts";
import { defaultsFor } from "../accessories/defaults.ts";
import {
  assertCanAdd,
  ownAccessories,
  routeAccessories,
  setRouteAccessoryLinks,
} from "../accessories/links.ts";
import type { Activity } from "../calculations/types.ts";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import { routeTags, setRouteTags } from "../tags/tags.ts";
import { activityColumns, type Derived, derive } from "./derived.ts";
import { localDate } from "./dates.ts";
import { withAccountLock } from "./lock.ts";
import { routeNotFound, visibleRoutes } from "./scope.ts";
import { loadRoute, loadTrace } from "./statistics.ts";

export interface Changes {
  nombre?: string | undefined;
  notas?: string | undefined;
  actividad?: Activity | undefined;
  /** La lista completa que debe quedar. */
  etiquetas?: string[] | undefined;
  /** La lista completa de identificadores que debe quedar. */
  accesorios?: number[] | undefined;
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
  actor: Actor,
  now: Date,
) {
  const current = await visibleRoutes(trx, accountId)
    .select(["actividad", "trazado_id", "nombre", "notas", "inicio"])
    .where("rutas.id", "=", id)
    .executeTakeFirst();
  if (!current) throw routeNotFound();

  const { nombre, notas, actividad, etiquetas, accesorios } = changes;
  const corrected = actividad !== undefined && actividad !== current.actividad;
  // Las cifras no sirven si mientras tanto han cambiado los puntos o la actividad.
  if (corrected && computed?.traceId !== current.trazado_id) return undefined;

  const beforeTags = await routeTags(trx, accountId, id);
  const beforeAccessories = await routeAccessories(trx, accountId, id);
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

  if (accesorios !== undefined) {
    const choices = await ownAccessories(trx, accountId, accesorios);
    const existing = new Map(beforeAccessories.map((item) => [item.id, item]));
    const newIds = accesorios.filter((item) => !existing.has(item));
    if (newIds.length) {
      const timeZone = await timeZoneOf(trx, accountId);
      const day = localDate(current.inicio, timeZone);
      for (const item of newIds) await assertCanAdd(choices.get(item)!, day);
    }
    const defaults =
      corrected
        ? new Set(
            (await defaultsFor(trx, accountId, actividad!, current.inicio)).map(
              (item) => item.id,
            ),
          )
        : undefined;
    const links = accesorios.map((accesorioId) => {
      const was = existing.get(accesorioId);
      if (corrected) {
        if (was && !was.automatico) {
          return { accesorio_id: accesorioId, automatico: false };
        }
        return { accesorio_id: accesorioId, automatico: defaults!.has(accesorioId) };
      }
      return { accesorio_id: accesorioId, automatico: was ? was.automatico : false };
    });
    await setRouteAccessoryLinks(trx, id, links);
  } else if (corrected) {
    const defaults = await defaultsFor(trx, accountId, actividad!, current.inicio);
    const manual = new Set(
      beforeAccessories.filter((item) => !item.automatico).map((item) => item.id),
    );
    const links = [
      ...beforeAccessories
        .filter((item) => !item.automatico)
        .map((item) => ({ accesorio_id: item.id, automatico: false })),
      ...defaults
        .filter((item) => !manual.has(item.id))
        .map((item) => ({ accesorio_id: item.id, automatico: true })),
    ];
    await setRouteAccessoryLinks(trx, id, links);
  }

  const saved = await visibleRoutes(trx, accountId)
    .select(["rutas.id", "nombre", "notas", "actividad", "inicio"])
    .where("rutas.id", "=", id)
    .executeTakeFirstOrThrow();
  const afterTags = await routeTags(trx, accountId, id);
  const afterAccessories = await routeAccessories(trx, accountId, id);
  const cambios = routeChanges(
    {
      nombre: current.nombre,
      actividad: current.actividad,
      etiquetas: beforeTags.map((tag) => tag.nombre),
      accesorios: beforeAccessories.map((item) => ({ id: item.id, modelo: item.modelo })),
    },
    {
      nombre: saved.nombre,
      actividad: saved.actividad,
      etiquetas: afterTags.map((tag) => tag.nombre),
      accesorios: afterAccessories.map((item) => ({ id: item.id, modelo: item.modelo })),
    },
    current.notas !== saved.notas,
  );
  if (cambios.length) {
    await record(trx, accountId, now, {
      tipo: "ruta",
      suceso: "editada",
      actor,
      rutas: [
        {
          rutaId: id,
          inicio: saved.inicio,
          actividad: saved.actividad,
          nombre: saved.nombre,
          datos: { cambios },
        },
      ],
    });
  }
  return {
    id: saved.id,
    nombre: saved.nombre,
    notas: saved.notas,
    actividad: saved.actividad,
    etiquetas: afterTags,
    accesorios: afterAccessories,
  };
}

export async function editRoute(
  db: Database,
  accountId: number,
  id: number,
  changes: Changes,
  actor: Actor,
  now: Date,
) {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    // Fuera de la transacción: una ruta enorme puede tardar segundos.
    const computed =
      changes.actividad === undefined
        ? undefined
        : await recalculate(db, accountId, id, changes.actividad);
    const saved = await withAccountLock(db, accountId, (trx) =>
      save(trx, accountId, id, changes, computed, actor, now),
    );
    if (saved) return saved;
  }
  throw new AppError(
    409,
    "ROUTE_CHANGED",
    "La ruta ha cambiado mientras se guardaba. Inténtalo de nuevo",
  );
}
