// Gestión de los tipos de accesorio de una cuenta.
import type { Actor } from "../activity/client.ts";
import { record } from "../activity/record.ts";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import { accessoryTypeNotFound } from "./common.ts";

export interface AccessoryTypeView {
  id: number;
  nombre: string;
  accesorios: number;
}

async function countForType(db: Database, accountId: number, id: number): Promise<number> {
  const row = await db
    .selectFrom("accesorios")
    .select((eb) => eb.fn.countAll().as("total"))
    .where("cuenta_id", "=", accountId)
    .where("tipo_id", "=", id)
    .executeTakeFirstOrThrow();
  return Number(row.total);
}

export async function listAccessoryTypes(
  db: Database,
  accountId: number,
): Promise<AccessoryTypeView[]> {
  const rows = await db
    .selectFrom("tipos_accesorio")
    .leftJoin("accesorios", "accesorios.tipo_id", "tipos_accesorio.id")
    .select((eb) => [
      "tipos_accesorio.id",
      "tipos_accesorio.nombre",
      eb.fn.count("accesorios.id").as("accesorios"),
    ])
    .where("tipos_accesorio.cuenta_id", "=", accountId)
    .groupBy(["tipos_accesorio.id", "tipos_accesorio.nombre"])
    .orderBy("tipos_accesorio.nombre")
    .orderBy("tipos_accesorio.id")
    .execute();
  return rows.map((row) => ({
    id: row.id,
    nombre: row.nombre,
    accesorios: Number(row.accesorios),
  }));
}

async function ownType(db: Database, accountId: number, id: number) {
  const type = await db
    .selectFrom("tipos_accesorio")
    .select(["id", "nombre"])
    .where("id", "=", id)
    .where("cuenta_id", "=", accountId)
    .executeTakeFirst();
  if (!type) throw accessoryTypeNotFound();
  return type;
}

/** Renombra o, si otro tipo ya se llama así y se confirma, los une en el que ya tenía el nombre. */
export async function renameAccessoryType(
  trx: Database,
  accountId: number,
  id: number,
  name: string,
  merge: boolean,
  actor: Actor,
  now: Date,
): Promise<AccessoryTypeView> {
  const current = await ownType(trx, accountId, id);
  const other = await trx
    .selectFrom("tipos_accesorio")
    .select(["id", "nombre"])
    .where("cuenta_id", "=", accountId)
    .where("nombre", "=", name)
    .executeTakeFirst();

  if (!other || other.id === id) {
    if (current.nombre !== name) {
      const accesorios = await countForType(trx, accountId, id);
      await trx
        .updateTable("tipos_accesorio")
        .set({ nombre: name })
        .where("id", "=", id)
        .where("cuenta_id", "=", accountId)
        .execute();
      await record(trx, accountId, now, {
        tipo: "accesorio",
        suceso: "tipo_renombrado",
        actor,
        datos: { antes: current.nombre, despues: name, accesorios },
      });
      return { id, nombre: name, accesorios };
    }
    return { id, nombre: name, accesorios: await countForType(trx, accountId, id) };
  }

  if (!merge) {
    throw new AppError(409, "TYPE_EXISTS", "Ya tienes un tipo con ese nombre");
  }

  const moved = await trx
    .selectFrom("accesorios")
    .select(["id"])
    .where("cuenta_id", "=", accountId)
    .where("tipo_id", "=", id)
    .execute();
  const accesorios = moved.length;

  // Al juntar dos por defecto en la misma actividad se queda el del tipo que permanece.
  const keepActivities = await trx
    .selectFrom("accesorios_actividades")
    .innerJoin("accesorios", "accesorios.id", "accesorios_actividades.accesorio_id")
    .select("accesorios_actividades.actividad")
    .distinct()
    .where("accesorios.cuenta_id", "=", accountId)
    .where("accesorios.tipo_id", "=", other.id)
    .execute();
  const kept = new Set(keepActivities.map((row) => row.actividad));
  if (moved.length && kept.size) {
    const drop = await trx
      .selectFrom("accesorios_actividades")
      .innerJoin("accesorios", "accesorios.id", "accesorios_actividades.accesorio_id")
      .select(["accesorios_actividades.accesorio_id", "accesorios_actividades.actividad"])
      .where("accesorios.cuenta_id", "=", accountId)
      .where("accesorios.tipo_id", "=", id)
      .where("accesorios_actividades.actividad", "in", [...kept])
      .execute();
    for (const row of drop) {
      await trx
        .deleteFrom("accesorios_actividades")
        .where("accesorio_id", "=", row.accesorio_id)
        .where("actividad", "=", row.actividad)
        .execute();
    }
  }

  if (moved.length) {
    await trx
      .updateTable("accesorios")
      .set({ tipo_id: other.id })
      .where("cuenta_id", "=", accountId)
      .where("tipo_id", "=", id)
      .execute();
  }
  await trx
    .deleteFrom("tipos_accesorio")
    .where("id", "=", id)
    .where("cuenta_id", "=", accountId)
    .execute();
  await record(trx, accountId, now, {
    tipo: "accesorio",
    suceso: "tipo_unido",
    actor,
    datos: { antes: current.nombre, despues: other.nombre, accesorios },
  });
  return {
    id: other.id,
    nombre: other.nombre,
    accesorios: await countForType(trx, accountId, other.id),
  };
}

export async function deleteAccessoryType(
  trx: Database,
  accountId: number,
  id: number,
  now: Date,
  actor: Actor,
): Promise<void> {
  const current = await ownType(trx, accountId, id);
  const accesorios = await countForType(trx, accountId, id);
  await trx
    .deleteFrom("tipos_accesorio")
    .where("id", "=", id)
    .where("cuenta_id", "=", accountId)
    .execute();
  await record(trx, accountId, now, {
    tipo: "accesorio",
    suceso: "tipo_eliminado",
    actor,
    datos: { antes: current.nombre, accesorios },
  });
}
