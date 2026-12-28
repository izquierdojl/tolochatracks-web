// Consultar, vaciar y borrar las entradas caducadas del registro.
import type { Activity } from "../calculations/types.ts";
import type { Database } from "../db/database.ts";
import { retryDeadlock } from "../db/deadlock.ts";
import type { Selectable } from "kysely";
import type { RegistryRoutesTable } from "../db/schema.ts";
import { withAccountLock } from "../tracks/lock.ts";
import { type Range } from "../tracks/dates.ts";
import { type Cursor, encodeCursor } from "../tracks/list.ts";
import type { Actor } from "./client.ts";
import type { Change } from "./changes.ts";
import type { ActivityType, ActivityOrigin } from "../db/schema.ts";
import type { NoticeData } from "./events.ts";
import { record } from "./record.ts";

export const ENTRY_PAGE_SIZE = 25;
export const ROUTE_PAGE_SIZE = 100;
export const ACTIVITY_MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000;
const DELETE_BATCH = 1000;

const cutoff = (now: Date) => new Date(now.getTime() - ACTIVITY_MAX_AGE_MS);

export interface ActivityRouteView {
  id: number | null;
  visible: boolean;
  inicio: string | null;
  actividad: Activity | null;
  nombre: string | null;
  resultado: string | null;
  cambios: Change[];
  motivo: NoticeData | null;
  avisos: NoticeData[];
}

export interface ActivityEntryView {
  id: number;
  fecha: string;
  tipo: ActivityType;
  suceso: string;
  origen: ActivityOrigin;
  error: boolean;
  archivo: string | null;
  ip: string | null;
  navegador: string | null;
  datos: unknown;
  numeroRutas: number;
  ruta: ActivityRouteView | null;
}

export interface ActivityFilter {
  tipo?: ActivityType | undefined;
  origen?: ActivityOrigin | undefined;
  range?: Range | undefined;
  errors?: boolean | undefined;
}

function parseDatos(value: string | null): unknown {
  if (value === null) return null;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

function routeView(
  row: Selectable<RegistryRoutesTable>,
  visible: boolean,
): ActivityRouteView {
  const datos = parseDatos(row.datos);
  const object =
    datos && typeof datos === "object" && !Array.isArray(datos)
      ? (datos as Record<string, unknown>)
      : {};
  return {
    id: row.ruta_id,
    visible: visible && row.ruta_id !== null,
    inicio: row.inicio?.toISOString() ?? null,
    actividad: row.actividad,
    nombre: row.nombre,
    resultado: row.resultado,
    cambios: Array.isArray(object.cambios) ? (object.cambios as Change[]) : [],
    motivo:
      object.motivo && typeof object.motivo === "object"
        ? (object.motivo as NoticeData)
        : null,
    avisos: Array.isArray(object.avisos) ? (object.avisos as NoticeData[]) : [],
  };
}

async function visibleRouteIds(
  db: Database,
  accountId: number,
  routeIds: number[],
): Promise<Set<number>> {
  if (!routeIds.length) return new Set();
  const rows = await db
    .selectFrom("rutas")
    .select("id")
    .where("cuenta_id", "=", accountId)
    .where("eliminada_en", "is", null)
    .where("id", "in", routeIds)
    .execute();
  return new Set(rows.map((row) => row.id));
}

export async function listActivity(
  db: Database,
  accountId: number,
  filter: ActivityFilter,
  now: Date,
  cursor?: Cursor,
): Promise<{ entradas: ActivityEntryView[]; siguiente: string | null }> {
  let query = db
    .selectFrom("registro")
    .selectAll()
    .where("cuenta_id", "=", accountId)
    .where("fecha", ">", cutoff(now));
  if (filter.tipo) query = query.where("tipo", "=", filter.tipo);
  if (filter.origen) query = query.where("origen", "=", filter.origen);
  if (filter.range?.since) query = query.where("fecha", ">=", filter.range.since);
  if (filter.range?.before) query = query.where("fecha", "<", filter.range.before);
  if (filter.errors) query = query.where("error", "=", true);
  if (cursor) {
    const start = cursor.start;
    const id = cursor.id;
    query = query.where((eb) =>
      eb.or([
        eb("fecha", "<", start),
        eb.and([eb("fecha", "=", start), eb("id", "<", id)]),
      ]),
    );
  }
  const rows = await query
    .orderBy("fecha", "desc")
    .orderBy("id", "desc")
    .limit(ENTRY_PAGE_SIZE + 1)
    .execute();
  const page = rows.slice(0, ENTRY_PAGE_SIZE);
  const last = page[page.length - 1];
  const ids = page.map((row) => row.id);

  const counts = new Map<number, number>();
  const single = new Map<number, Selectable<RegistryRoutesTable>>();
  if (ids.length) {
    const counted = await db
      .selectFrom("registro_rutas")
      .select((eb) => ["entrada_id", eb.fn.countAll().as("total")])
      .where("entrada_id", "in", ids)
      .groupBy("entrada_id")
      .execute();
    for (const { entrada_id, total } of counted) counts.set(entrada_id, Number(total));
    // Los datos, solo de las entradas de una ruta: un lote puede tener miles.
    const alone = ids.filter((id) => counts.get(id) === 1);
    if (alone.length) {
      const routes = await db
        .selectFrom("registro_rutas")
        .selectAll()
        .where("entrada_id", "in", alone)
        .execute();
      for (const row of routes) single.set(row.entrada_id, row);
    }
  }
  const visible = await visibleRouteIds(
    db,
    accountId,
    [...single.values()].flatMap((row) => (row.ruta_id === null ? [] : [row.ruta_id])),
  );

  const entradas = page.map((row): ActivityEntryView => {
    const only = single.get(row.id);
    return {
      id: row.id,
      fecha: row.fecha.toISOString(),
      tipo: row.tipo,
      suceso: row.suceso,
      origen: row.origen,
      error: Boolean(row.error),
      archivo: row.archivo,
      ip: row.ip,
      navegador: row.navegador,
      datos: parseDatos(row.datos),
      numeroRutas: counts.get(row.id) ?? 0,
      ruta: only ? routeView(only, only.ruta_id !== null && visible.has(only.ruta_id)) : null,
    };
  });

  return {
    entradas,
    siguiente:
      rows.length > ENTRY_PAGE_SIZE && last
        ? encodeCursor({ start: last.fecha, id: last.id })
        : null,
  };
}

export async function listEntryRoutes(
  db: Database,
  accountId: number,
  entryId: number,
  now: Date,
  cursor?: number,
): Promise<{ rutas: ActivityRouteView[]; siguiente: string | null } | undefined> {
  const entry = await db
    .selectFrom("registro")
    .select("id")
    .where("id", "=", entryId)
    .where("cuenta_id", "=", accountId)
    .where("fecha", ">", cutoff(now))
    .executeTakeFirst();
  if (!entry) return undefined;

  let query = db
    .selectFrom("registro_rutas")
    .selectAll()
    .where("entrada_id", "=", entryId);
  if (cursor !== undefined) query = query.where("posicion", ">=", cursor);
  const rows = await query
    .orderBy("posicion")
    .limit(ROUTE_PAGE_SIZE + 1)
    .execute();
  const page = rows.slice(0, ROUTE_PAGE_SIZE);
  const last = page[page.length - 1];
  const routeIds = [
    ...new Set(page.flatMap((row) => (row.ruta_id === null ? [] : [row.ruta_id]))),
  ];
  const visible = await visibleRouteIds(db, accountId, routeIds);
  return {
    rutas: page.map((row) =>
      routeView(row, row.ruta_id !== null && visible.has(row.ruta_id)),
    ),
    siguiente:
      rows.length > ROUTE_PAGE_SIZE && last ? String(last.posicion + 1) : null,
  };
}

/** Vacía el registro y deja constancia en una sola transacción. */
export async function clearActivity(
  db: Database,
  accountId: number,
  now: Date,
  actor: Actor,
): Promise<void> {
  await withAccountLock(db, accountId, async (trx) => {
    await trx.deleteFrom("registro").where("cuenta_id", "=", accountId).execute();
    await record(trx, accountId, now, {
      tipo: "acceso",
      suceso: "registro_vaciado",
      actor,
    });
  });
}

/** Borra las entradas caducadas en grupos, sin tocar las vigentes. */
export async function purgeActivity(
  db: Database,
  now: () => Date,
  stopping: () => boolean = () => false,
): Promise<number> {
  let purged = 0;
  while (!stopping()) {
    const rows = await db
      .selectFrom("registro")
      .select("id")
      .where("fecha", "<=", cutoff(now()))
      .orderBy("fecha")
      .orderBy("id")
      .limit(DELETE_BATCH)
      .execute();
    if (!rows.length) break;
    const ids = rows.map((row) => row.id);
    await retryDeadlock(() =>
      db.deleteFrom("registro").where("id", "in", ids).execute(),
    );
    purged += ids.length;
  }
  return purged;
}
