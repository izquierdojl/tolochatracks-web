// Consultas del historial. No abren ningún trazado. Todas filtran por la cuenta
// y dejan fuera la papelera.
import { accessoriesOfRoutes } from "../accessories/links.ts";
import type { Activity } from "../calculations/types.ts";
import type { Database } from "../db/database.ts";
import { tagsOfRoutes } from "../tags/tags.ts";
import type { Range } from "./dates.ts";
import { visibleRoutes } from "./scope.ts";
import { searchConditions } from "./search.ts";

export const PAGE_SIZE = 25;

export interface Filter {
  activity?: Activity | undefined;
  range?: Range;
  text?: string | undefined;
  /** Identificadores: la ruta debe tenerlas todas. */
  tags?: number[] | undefined;
}

export function filtered(db: Database, accountId: number, filter: Filter) {
  const { activity, range, text, tags = [] } = filter;
  let query = visibleRoutes(db, accountId);
  if (activity) query = query.where("actividad", "=", activity);
  if (range?.since) query = query.where("inicio", ">=", range.since);
  if (range?.before) query = query.where("inicio", "<", range.before);
  for (const condition of searchConditions(text ?? "")) query = query.where(condition);
  for (const tag of tags) {
    query = query.where((eb) =>
      eb.exists(
        eb
          .selectFrom("rutas_etiquetas")
          .innerJoin("etiquetas", "etiquetas.id", "rutas_etiquetas.etiqueta_id")
          .select("ruta_id")
          .whereRef("ruta_id", "=", "rutas.id")
          .where("etiquetas.id", "=", tag)
          .where("etiquetas.cuenta_id", "=", accountId),
      ),
    );
  }
  return query;
}

/** La última ruta de una página: la siguiente continúa a partir de ella. */
export interface Cursor {
  start: Date;
  id: number;
}

export const encodeCursor = ({ start, id }: Cursor) =>
  Buffer.from(`${start.getTime()}.${id}`).toString("base64url");

/** Solo admite la forma exacta que genera `encodeCursor`. */
export function decodeCursor(text: string): Cursor | undefined {
  const match = /^(-?\d{1,15})\.(\d{1,10})$/.exec(Buffer.from(text, "base64url").toString());
  if (!match) return undefined;
  const cursor = { start: new Date(Number(match[1])), id: Number(match[2]) };
  const year = cursor.start.getUTCFullYear();
  if (!(year >= 1000 && year <= 9999) || cursor.id < 1 || cursor.id > 4_294_967_295) {
    return undefined;
  }
  return encodeCursor(cursor) === text ? cursor : undefined;
}

export async function totals(db: Database, accountId: number, filter: Filter) {
  const row = await filtered(db, accountId, filter)
    .select((eb) => [
      eb.fn.countAll().as("rutas"),
      eb.fn.sum("distancia").as("distancia"),
      eb.fn.sum("tiempo_activo_ms").as("tiempo"),
      eb.fn.sum("desnivel_positivo").as("desnivel"),
    ])
    .executeTakeFirstOrThrow();
  // Las sumas de enteros llegan como texto, y sin filas son nulas.
  return {
    rutas: Number(row.rutas),
    distanciaMetros: Number(row.distancia ?? 0),
    tiempoActivoSegundos: Number(row.tiempo ?? 0) / 1000,
    desnivelPositivoMetros: Number(row.desnivel ?? 0),
  };
}

/** Lo que se muestra de cada ruta en un listado. */
export const LISTED_COLUMNS = [
  "id",
  "nombre",
  "actividad",
  "inicio",
  "distancia",
  "tiempo_activo_ms",
  "velocidad_media_total",
  "desnivel_positivo",
  "miniatura",
] as const;

interface ListedRow {
  id: number;
  nombre: string | null;
  actividad: Activity;
  inicio: Date;
  distancia: number;
  tiempo_activo_ms: number;
  velocidad_media_total: number | null;
  desnivel_positivo: number;
  miniatura: string | null;
}

export async function listedRoutes(db: Database, accountId: number, rows: ListedRow[]) {
  const ids = rows.map((row) => row.id);
  const tags = await tagsOfRoutes(db, accountId, ids);
  const accessories = await accessoriesOfRoutes(db, accountId, ids);
  return rows.map((row) => ({
    id: row.id,
    nombre: row.nombre,
    actividad: row.actividad,
    inicio: row.inicio.toISOString(),
    distanciaMetros: row.distancia,
    tiempoActivoSegundos: row.tiempo_activo_ms / 1000,
    velocidadMediaTotal: row.velocidad_media_total,
    desnivelPositivoMetros: row.desnivel_positivo,
    miniatura: row.miniatura === null ? null : (JSON.parse(row.miniatura) as number[]),
    etiquetas: tags.get(row.id)!,
    accesorios: accessories.get(row.id)!,
  }));
}

/** De la más reciente a la más antigua, con los totales de todo lo filtrado. */
export async function listRoutes(
  db: Database,
  accountId: number,
  filter: Filter,
  cursor?: Cursor,
) {
  let query = filtered(db, accountId, filter);
  if (cursor) {
    query = query.where((eb) =>
      eb.or([
        eb("inicio", "<", cursor.start),
        eb.and([eb("inicio", "=", cursor.start), eb("id", "<", cursor.id)]),
      ]),
    );
  }
  const rows = await query
    .select(LISTED_COLUMNS)
    .orderBy("inicio", "desc")
    .orderBy("id", "desc")
    // Una más para saber si quedan.
    .limit(PAGE_SIZE + 1)
    .execute();

  const page = rows.slice(0, PAGE_SIZE);
  const last = page[page.length - 1];
  return {
    rutas: await listedRoutes(db, accountId, page),
    siguiente:
      rows.length > PAGE_SIZE && last ? encodeCursor({ start: last.inicio, id: last.id }) : null,
    totales: await totals(db, accountId, filter),
  };
}
