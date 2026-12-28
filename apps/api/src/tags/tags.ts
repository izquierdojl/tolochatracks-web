// Las etiquetas de una cuenta. Las escrituras, siempre con la cuenta bloqueada.
// Si dos nombres son la misma etiqueta lo decide MariaDB, con su clave única.
import type { Actor } from "../activity/client.ts";
import { compareFields, type Change } from "../activity/changes.ts";
import { record } from "../activity/record.ts";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import { requireAll, visibleRoutes } from "../tracks/scope.ts";
import { MAX_ROUTE_TAGS } from "./names.ts";

export interface Tag {
  id: number;
  nombre: string;
}

const tagNotFound = () => new AppError(404, "NOT_FOUND", "La etiqueta no existe");

const tooManyTags = () =>
  new AppError(
    409,
    "TOO_MANY_TAGS",
    `Alguna ruta pasaría de ${MAX_ROUTE_TAGS} etiquetas: no se ha cambiado nada`,
  );

const byName = (db: Database, accountId: number, name: string) =>
  db
    .selectFrom("etiquetas")
    .select(["id", "nombre"])
    .where("cuenta_id", "=", accountId)
    .where("nombre", "=", name)
    .executeTakeFirst();

/** Los identificadores de esos nombres, sin repetir; crea los que falten. */
async function ensureTags(
  trx: Database,
  accountId: number,
  names: string[],
  max = Infinity,
): Promise<number[]> {
  const ids = new Set<number>();
  for (const nombre of names) {
    if (ids.size >= max) break;
    const found = await byName(trx, accountId, nombre);
    if (found) {
      ids.add(found.id);
      continue;
    }
    const { insertId } = await trx
      .insertInto("etiquetas")
      .values({ cuenta_id: accountId, nombre })
      .executeTakeFirstOrThrow();
    ids.add(Number(insertId));
  }
  return [...ids];
}

async function link(trx: Database, routes: number[], tags: number[]): Promise<void> {
  const values = routes.flatMap((ruta_id) => tags.map((etiqueta_id) => ({ ruta_id, etiqueta_id })));
  // Las que ya estaban se quedan como estaban.
  if (values.length) await trx.insertInto("rutas_etiquetas").ignore().values(values).execute();
}

/** `names` es la lista completa que debe quedar. */
export async function setRouteTags(
  trx: Database,
  accountId: number,
  routeId: number,
  names: string[],
): Promise<void> {
  const tags = await ensureTags(trx, accountId, names);
  await trx.deleteFrom("rutas_etiquetas").where("ruta_id", "=", routeId).execute();
  await link(trx, [routeId], tags);
}

/** Las de un archivo: solo si la ruta no tiene ninguna, y las primeras 20. */
export async function fillRouteTags(
  trx: Database,
  accountId: number,
  routeId: number,
  names: string[],
): Promise<void> {
  if (!names.length) return;
  const any = await trx
    .selectFrom("rutas_etiquetas")
    .select("ruta_id")
    .where("ruta_id", "=", routeId)
    .limit(1)
    .executeTakeFirst();
  if (!any) await link(trx, [routeId], await ensureTags(trx, accountId, names, MAX_ROUTE_TAGS));
}

/** Las de cada ruta, por orden alfabético. */
export async function tagsOfRoutes(
  db: Database,
  accountId: number,
  routeIds: number[],
): Promise<Map<number, Tag[]>> {
  const map = new Map<number, Tag[]>(routeIds.map((id) => [id, []]));
  if (!routeIds.length) return map;
  const rows = await db
    .selectFrom("rutas_etiquetas")
    .innerJoin("etiquetas", "etiquetas.id", "rutas_etiquetas.etiqueta_id")
    .select(["ruta_id", "etiquetas.id", "nombre"])
    .where("etiquetas.cuenta_id", "=", accountId)
    .where("ruta_id", "in", routeIds)
    .orderBy("nombre")
    .orderBy("etiquetas.id")
    .execute();
  for (const { ruta_id, id, nombre } of rows) map.get(ruta_id)!.push({ id, nombre });
  return map;
}

export async function routeTags(db: Database, accountId: number, routeId: number): Promise<Tag[]> {
  return (await tagsOfRoutes(db, accountId, [routeId])).get(routeId)!;
}

/** Con cuántas rutas del historial usa cada una: las de la papelera no cuentan. */
export async function listTags(db: Database, accountId: number) {
  const rows = await db
    .selectFrom("etiquetas")
    .leftJoin("rutas_etiquetas", "rutas_etiquetas.etiqueta_id", "etiquetas.id")
    .leftJoin("rutas", (join) =>
      join.onRef("rutas.id", "=", "rutas_etiquetas.ruta_id").on("rutas.eliminada_en", "is", null),
    )
    .select((eb) => ["etiquetas.id", "etiquetas.nombre", eb.fn.count("rutas.id").as("rutas")])
    .where("etiquetas.cuenta_id", "=", accountId)
    .groupBy(["etiquetas.id", "etiquetas.nombre"])
    .orderBy("etiquetas.nombre")
    .orderBy("etiquetas.id")
    .execute();
  return rows.map((row) => ({ id: row.id, nombre: row.nombre, rutas: Number(row.rutas) }));
}

const namesOf = (map: Map<number, Tag[]>, id: number) =>
  (map.get(id) ?? []).map((tag) => tag.nombre);

/** Añade y quita en un lote, sin tocar las demás etiquetas de cada ruta. */
export async function tagRoutes(
  trx: Database,
  accountId: number,
  ids: number[],
  add: string[],
  remove: number[],
  actor: Actor,
  now: Date,
): Promise<void> {
  await requireAll(visibleRoutes(trx, accountId), ids);
  const before = await tagsOfRoutes(trx, accountId, ids);
  if (remove.length) {
    const own = await trx
      .selectFrom("etiquetas")
      .select("id")
      .where("cuenta_id", "=", accountId)
      .where("id", "in", remove)
      .execute();
    if (own.length !== remove.length) throw tagNotFound();
    await trx
      .deleteFrom("rutas_etiquetas")
      .where("ruta_id", "in", ids)
      .where("etiqueta_id", "in", remove)
      .execute();
  }
  await link(trx, ids, await ensureTags(trx, accountId, add));
  // Al final: si se supera, la transacción deshace también las etiquetas creadas.
  const over = await trx
    .selectFrom("rutas_etiquetas")
    .select("ruta_id")
    .where("ruta_id", "in", ids)
    .groupBy("ruta_id")
    .having((eb) => eb.fn.countAll(), ">", MAX_ROUTE_TAGS)
    .limit(1)
    .executeTakeFirst();
  if (over) throw tooManyTags();

  const after = await tagsOfRoutes(trx, accountId, ids);
  const changed: { id: number; antes: string[]; despues: string[]; cambios: Change[] }[] = [];
  for (const id of ids) {
    const antes = namesOf(before, id);
    const despues = namesOf(after, id);
    const cambios = compareFields({ etiquetas: antes }, { etiquetas: despues });
    if (cambios.length) changed.push({ id, antes, despues, cambios });
  }
  if (!changed.length) return;

  const added: string[] = [];
  const removed: string[] = [];
  for (const route of changed) {
    for (const name of route.despues) {
      if (!route.antes.includes(name) && !added.includes(name)) added.push(name);
    }
    for (const name of route.antes) {
      if (!route.despues.includes(name) && !removed.includes(name)) removed.push(name);
    }
  }
  const changedIds = changed.map((route) => route.id);
  const info = await visibleRoutes(trx, accountId)
    .select(["id", "inicio", "actividad", "nombre"])
    .where("id", "in", changedIds)
    .execute();
  const byId = new Map(info.map((row) => [row.id, row]));
  await record(trx, accountId, now, {
    tipo: "etiqueta",
    suceso: "lote",
    actor,
    datos: { anadidas: added, quitadas: removed },
    rutas: changed.flatMap((route) => {
      const row = byId.get(route.id);
      return row
        ? [
            {
              rutaId: route.id,
              inicio: row.inicio,
              actividad: row.actividad,
              nombre: row.nombre,
              datos: { cambios: route.cambios },
            },
          ]
        : [];
    }),
  });
}

async function ownTag(db: Database, accountId: number, id: number): Promise<Tag> {
  const tag = await db
    .selectFrom("etiquetas")
    .select(["id", "nombre"])
    .where("id", "=", id)
    .where("cuenta_id", "=", accountId)
    .executeTakeFirst();
  if (!tag) throw tagNotFound();
  return tag;
}

async function routesWithTag(trx: Database, id: number): Promise<number> {
  const row = await trx
    .selectFrom("rutas_etiquetas")
    .select((eb) => eb.fn.countAll().as("total"))
    .where("etiqueta_id", "=", id)
    .executeTakeFirstOrThrow();
  return Number(row.total);
}

/**
 * Renombra o, si otra etiqueta ya se llama así y se ha confirmado, las une: queda
 * la que tenía ese nombre. Devuelve la que queda.
 */
export async function renameTag(
  trx: Database,
  accountId: number,
  id: number,
  name: string,
  merge: boolean,
  actor: Actor,
  now: Date,
): Promise<Tag> {
  const current = await ownTag(trx, accountId, id);
  const other = await byName(trx, accountId, name);
  if (!other || other.id === id) {
    if (current.nombre !== name) {
      const rutas = await routesWithTag(trx, id);
      await trx.updateTable("etiquetas").set({ nombre: name }).where("id", "=", id).execute();
      await record(trx, accountId, now, {
        tipo: "etiqueta",
        suceso: "renombrada",
        actor,
        datos: { antes: current.nombre, despues: name, rutas },
      });
    }
    return { id, nombre: name };
  }
  if (!merge) {
    throw new AppError(409, "TAG_EXISTS", "Ya tienes una etiqueta con ese nombre");
  }
  const rutas = await routesWithTag(trx, id);
  const routes = await trx
    .selectFrom("rutas_etiquetas")
    .select("ruta_id")
    .where("etiqueta_id", "=", id)
    .execute();
  await link(
    trx,
    routes.map((route) => route.ruta_id),
    [other.id],
  );
  await trx.deleteFrom("etiquetas").where("id", "=", id).execute();
  await record(trx, accountId, now, {
    tipo: "etiqueta",
    suceso: "unida",
    actor,
    datos: { antes: current.nombre, despues: other.nombre, rutas },
  });
  return other;
}

export async function deleteTag(
  trx: Database,
  accountId: number,
  id: number,
  actor: Actor,
  now: Date,
): Promise<void> {
  const current = await ownTag(trx, accountId, id);
  const rutas = await routesWithTag(trx, id);
  await trx.deleteFrom("etiquetas").where("id", "=", id).execute();
  await record(trx, accountId, now, {
    tipo: "etiqueta",
    suceso: "eliminada",
    actor,
    datos: { antes: current.nombre, rutas },
  });
}
