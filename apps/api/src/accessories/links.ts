// Asociación de accesorios con rutas: a mano, en lote, automática y a rutas anteriores.
import { sql } from "kysely";
import type { Actor } from "../activity/client.ts";
import type { Change } from "../activity/changes.ts";
import { record } from "../activity/record.ts";
import type { Activity } from "../calculations/types.ts";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import { dayRange, localDate } from "../tracks/dates.ts";
import { requireAll, visibleRoutes } from "../tracks/scope.ts";
import { accessoryNotFound, dayOf, timeZoneOf, validationError } from "./common.ts";
import { defaultsFor } from "./defaults.ts";

export interface RouteAccessory {
  id: number;
  modelo: string;
  automatico: boolean;
}

export interface AccessoryChoice {
  id: number;
  modelo: string;
  adquirido: string;
  retirado: string | null;
}

const retiredError = (modelo: string) =>
  new AppError(
    409,
    "ACCESSORY_RETIRED",
    `El accesorio «${modelo}» está retirado y no se puede añadir a una ruta posterior a su retirada`,
  );

/** Los accesorios de cada ruta, por orden alfabético del modelo. */
export async function accessoriesOfRoutes(
  db: Database,
  accountId: number,
  routeIds: number[],
): Promise<Map<number, RouteAccessory[]>> {
  const map = new Map<number, RouteAccessory[]>(routeIds.map((id) => [id, []]));
  if (!routeIds.length) return map;
  const rows = await db
    .selectFrom("rutas_accesorios")
    .innerJoin("accesorios", "accesorios.id", "rutas_accesorios.accesorio_id")
    .select([
      "rutas_accesorios.ruta_id",
      "accesorios.id",
      "accesorios.modelo",
      "rutas_accesorios.automatico",
    ])
    .where("accesorios.cuenta_id", "=", accountId)
    .where("rutas_accesorios.ruta_id", "in", routeIds)
    .orderBy("accesorios.modelo")
    .orderBy("accesorios.id")
    .execute();
  for (const row of rows) {
    map.get(row.ruta_id)?.push({
      id: row.id,
      modelo: row.modelo,
      automatico: Boolean(row.automatico),
    });
  }
  return map;
}

export async function routeAccessories(
  db: Database,
  accountId: number,
  routeId: number,
): Promise<RouteAccessory[]> {
  return (await accessoriesOfRoutes(db, accountId, [routeId])).get(routeId) ?? [];
}

/** Comprueba que todos son de la cuenta; si falta alguno responde 404. */
export async function ownAccessories(
  db: Database,
  accountId: number,
  ids: number[],
): Promise<Map<number, AccessoryChoice>> {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Map();
  const rows = (await db
    .selectFrom("accesorios")
    .select([
      "id",
      "modelo",
      dayOf("adquirido").as("adquirido"),
      dayOf("retirado").as("retirado"),
    ])
    .where("cuenta_id", "=", accountId)
    .where("id", "in", unique)
    .execute()) as AccessoryChoice[];
  if (rows.length !== unique.length) throw accessoryNotFound();
  return new Map(rows.map((row) => [row.id, row]));
}

export async function setRouteAccessoryLinks(
  trx: Database,
  routeId: number,
  links: { accesorio_id: number; automatico: boolean }[],
): Promise<void> {
  await trx.deleteFrom("rutas_accesorios").where("ruta_id", "=", routeId).execute();
  if (links.length) {
    await trx
      .insertInto("rutas_accesorios")
      .values(links.map((link) => ({ ruta_id: routeId, ...link })))
      .execute();
  }
}

/** Al importar una ruta nueva: le asigna los accesorios por defecto de su actividad. */
export async function fillRouteAccessories(
  trx: Database,
  accountId: number,
  routeId: number,
  activity: Activity,
  start: Date,
): Promise<void> {
  const defaults = await defaultsFor(trx, accountId, activity, start);
  if (!defaults.length) return;
  await trx
    .insertInto("rutas_accesorios")
    .ignore()
    .values(
      defaults.map((item) => ({
        ruta_id: routeId,
        accesorio_id: item.id,
        automatico: true,
      })),
    )
    .execute();
}

export async function assertCanAdd(
  accessory: AccessoryChoice,
  routeDay: string,
): Promise<void> {
  if (accessory.retirado !== null && routeDay > accessory.retirado) {
    throw retiredError(accessory.modelo);
  }
}

interface RouteInfo {
  id: number;
  inicio: Date;
  actividad: Activity;
  nombre: string | null;
}

function groupLinks(links: RouteAccessory[]): Map<number, RouteAccessory> {
  return new Map(links.map((link) => [link.id, link]));
}

const idsKey = (links: RouteAccessory[]) =>
  links
    .map((link) => link.id)
    .sort((a, b) => a - b)
    .join(",");

/** Añade y quita en un lote de rutas propias, todas o ninguna. */
export async function batchRouteAccessories(
  trx: Database,
  accountId: number,
  routeIds: number[],
  addIds: number[],
  removeIds: number[],
  actor: Actor,
  now: Date,
): Promise<void> {
  const add = [...new Set(addIds)];
  const remove = [...new Set(removeIds)];
  if (add.some((id) => remove.includes(id))) {
    throw validationError(
      "anadir",
      "Un accesorio no puede añadirse y quitarse a la vez",
    );
  }
  await requireAll(visibleRoutes(trx, accountId), routeIds);
  const choices = await ownAccessories(trx, accountId, [...add, ...remove]);
  const rows = (await visibleRoutes(trx, accountId)
    .select(["id", "inicio", "actividad", "nombre"])
    .where("id", "in", routeIds)
    .execute()) as RouteInfo[];
  const routes = new Map(rows.map((row) => [row.id, row]));

  const beforeLinks = await accessoriesOfRoutes(trx, accountId, routeIds);
  const before = new Map(
    routeIds.map((id) => [id, groupLinks(beforeLinks.get(id) ?? [])]),
  );

  if (remove.length) {
    await trx
      .deleteFrom("rutas_accesorios")
      .where("ruta_id", "in", routeIds)
      .where("accesorio_id", "in", remove)
      .execute();
  }

  if (add.length) {
    const retired = add
      .map((id) => choices.get(id)!)
      .filter((item) => item.retirado !== null);
    const timeZone = retired.length ? await timeZoneOf(trx, accountId) : undefined;
    const entries: { ruta_id: number; accesorio_id: number; automatico: boolean }[] = [];
    for (const routeId of routeIds) {
      const existing = before.get(routeId)!;
      const route = routes.get(routeId)!;
      for (const accesorioId of add) {
        if (existing.has(accesorioId)) continue;
        const accessory = choices.get(accesorioId)!;
        if (accessory.retirado !== null) {
          await assertCanAdd(accessory, localDate(route.inicio, timeZone!));
        }
        entries.push({ ruta_id: routeId, accesorio_id: accesorioId, automatico: false });
      }
    }
    for (let offset = 0; offset < entries.length; offset += 500) {
      await trx
        .insertInto("rutas_accesorios")
        .ignore()
        .values(entries.slice(offset, offset + 500))
        .execute();
    }
  }

  const afterLinks = await accessoriesOfRoutes(trx, accountId, routeIds);
  const changed: {
    route: RouteInfo;
    antes: string[];
    despues: string[];
    cambios: Change[];
  }[] = [];
  for (const routeId of routeIds) {
    const antes = beforeLinks.get(routeId) ?? [];
    const despues = afterLinks.get(routeId) ?? [];
    if (idsKey(antes) === idsKey(despues)) continue;
    const route = routes.get(routeId)!;
    changed.push({
      route,
      antes: antes.map((item) => item.modelo),
      despues: despues.map((item) => item.modelo),
      cambios: [{ campo: "accesorios", antes: antes.map((item) => item.modelo), despues: despues.map((item) => item.modelo) }],
    });
  }
  if (!changed.length) return;

  const addedModels: string[] = [];
  const removedModels: string[] = [];
  for (const entry of changed) {
    const beforeSet = new Set(before.get(entry.route.id)!.keys());
    const afterSet = new Set((afterLinks.get(entry.route.id) ?? []).map((item) => item.id));
    const beforeMap = before.get(entry.route.id)!;
    const afterMap = groupLinks(afterLinks.get(entry.route.id) ?? []);
    for (const [id, link] of afterMap) {
      if (!beforeSet.has(id) && !addedModels.includes(link.modelo)) addedModels.push(link.modelo);
    }
    for (const [id, link] of beforeMap) {
      if (!afterSet.has(id) && !removedModels.includes(link.modelo)) removedModels.push(link.modelo);
    }
  }
  await record(trx, accountId, now, {
    tipo: "accesorio",
    suceso: "lote",
    actor,
    datos: { anadidos: addedModels, quitados: removedModels },
    rutas: changed.map((entry) => ({
      rutaId: entry.route.id,
      inicio: entry.route.inicio,
      actividad: entry.route.actividad,
      nombre: entry.route.nombre,
      datos: { cambios: entry.cambios },
    })),
  });
}

async function ownAccessoryForPrevious(
  db: Database,
  accountId: number,
  id: number,
): Promise<AccessoryChoice> {
  const found = (await ownAccessories(db, accountId, [id])).get(id);
  if (!found) throw accessoryNotFound();
  return found;
}

function previousRange(accessory: AccessoryChoice, desde: string, timeZone: string) {
  return dayRange(desde, accessory.retirado ?? undefined, timeZone);
}

/** La única consulta de rutas anteriores: recuento, rutas anotadas e inserción. */
function previousRoutesQuery(
  db: Database,
  accountId: number,
  accessory: AccessoryChoice,
  id: number,
  desde: string,
  activities: Activity[],
  timeZone: string,
) {
  const range = previousRange(accessory, desde, timeZone);
  let query = visibleRoutes(db, accountId)
    .where("actividad", "in", activities)
    .where("inicio", ">=", range.since!)
    .where(
      sql<boolean>`not exists (select 1 from rutas_accesorios where rutas_accesorios.ruta_id = rutas.id and rutas_accesorios.accesorio_id = ${id})`,
    );
  if (range.before) query = query.where("inicio", "<", range.before);
  return query;
}

export async function countPreviousRoutes(
  db: Database,
  accountId: number,
  id: number,
  desde: string,
  activities: Activity[],
): Promise<number> {
  const accessory = await ownAccessoryForPrevious(db, accountId, id);
  const timeZone = await timeZoneOf(db, accountId);
  const row = await previousRoutesQuery(
    db,
    accountId,
    accessory,
    id,
    desde,
    activities,
    timeZone,
  )
    .select((eb) => eb.fn.countAll().as("total"))
    .executeTakeFirstOrThrow();
  return Number(row.total);
}

export async function addToPreviousRoutes(
  trx: Database,
  accountId: number,
  id: number,
  desde: string,
  activities: Activity[],
  actor: Actor,
  now: Date,
): Promise<number> {
  const accessory = await ownAccessoryForPrevious(trx, accountId, id);
  const timeZone = await timeZoneOf(trx, accountId);
  const matching = (await previousRoutesQuery(
    trx,
    accountId,
    accessory,
    id,
    desde,
    activities,
    timeZone,
  )
    .select(["id", "inicio", "actividad", "nombre"])
    .execute()) as RouteInfo[];

  const result = await trx
    .insertInto("rutas_accesorios")
    .columns(["ruta_id", "accesorio_id", "automatico"])
    .expression(
      previousRoutesQuery(trx, accountId, accessory, id, desde, activities, timeZone).select([
        sql<number>`rutas.id`.as("ruta_id"),
        sql<number>`${id}`.as("accesorio_id"),
        sql<boolean>`false`.as("automatico"),
      ]),
    )
    .executeTakeFirst();
  const added = Number(result.numInsertedOrUpdatedRows ?? 0);
  if (added === 0) return 0;

  await record(trx, accountId, now, {
    tipo: "accesorio",
    suceso: "lote",
    actor,
    datos: { anadidos: [accessory.modelo], quitados: [] },
    rutas: matching.map((route) => ({
      rutaId: route.id,
      inicio: route.inicio,
      actividad: route.actividad,
      nombre: route.nombre,
    })),
  });
  return added;
}
