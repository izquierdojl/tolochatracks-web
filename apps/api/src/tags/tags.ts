// Las etiquetas de una cuenta. Las escrituras, siempre con la cuenta bloqueada.
// Si dos nombres son la misma etiqueta lo decide MariaDB, con su clave única.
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

/** Añade y quita en un lote, sin tocar las demás etiquetas de cada ruta. */
export async function tagRoutes(
  trx: Database,
  accountId: number,
  ids: number[],
  add: string[],
  remove: number[],
): Promise<void> {
  await requireAll(visibleRoutes(trx, accountId), ids);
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
): Promise<Tag> {
  await ownTag(trx, accountId, id);
  const other = await byName(trx, accountId, name);
  if (!other || other.id === id) {
    await trx.updateTable("etiquetas").set({ nombre: name }).where("id", "=", id).execute();
    return { id, nombre: name };
  }
  if (!merge) {
    throw new AppError(409, "TAG_EXISTS", "Ya tienes una etiqueta con ese nombre");
  }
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
  return other;
}

export async function deleteTag(trx: Database, accountId: number, id: number): Promise<void> {
  await ownTag(trx, accountId, id);
  await trx.deleteFrom("etiquetas").where("id", "=", id).execute();
}
