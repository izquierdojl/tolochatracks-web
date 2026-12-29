// Fichas de accesorios: alta, edición, retirada, reactivación y eliminación.
import type { z } from "zod";
import type { Actor } from "../activity/client.ts";
import { type Change, compareFields } from "../activity/changes.ts";
import { record } from "../activity/record.ts";
import { ACTIVITIES, type Activity } from "../calculations/types.ts";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import { localDate } from "../tracks/dates.ts";
import { accessoryNotFound, dayOf, timeZoneOf, validationError } from "./common.ts";
import { applySubstitution, defaultInUse, findConflicts } from "./defaults.ts";
import type { createAccessoryBody, editAccessoryBody } from "./input.ts";
import { MAX_ACCESSORIES } from "./names.ts";
import { emptyUsage, type Usage, usageOf } from "./usage.ts";

export interface AccessoryTypeRef {
  id: number;
  nombre: string;
}

export interface AccessoryView {
  id: number;
  modelo: string;
  descripcion: string | null;
  precioCentimos: number;
  adquirido: string;
  retirado: string | null;
  tipo: AccessoryTypeRef | null;
  actividades: Activity[];
  fotoEn: string | null;
  /** Todas las asociadas, también las de la papelera. */
  rutas: number;
  uso: Usage;
}

interface BaseRow {
  id: number;
  modelo: string;
  descripcion: string | null;
  precio_centimos: number;
  adquirido: string;
  retirado: string | null;
  tipo_id: number | null;
  tipo_nombre: string | null;
  foto_en: Date | null;
}

const ACTIVITY_ORDER = new Map(ACTIVITIES.map((activity, index) => [activity, index]));
const sortedActivities = (list: Activity[]) =>
  [...list].sort((a, b) => (ACTIVITY_ORDER.get(a) ?? 0) - (ACTIVITY_ORDER.get(b) ?? 0));

async function baseRows(db: Database, accountId: number, id?: number): Promise<BaseRow[]> {
  let query = db
    .selectFrom("accesorios")
    .leftJoin("tipos_accesorio", "tipos_accesorio.id", "accesorios.tipo_id")
    .leftJoin("accesorios_fotos", "accesorios_fotos.accesorio_id", "accesorios.id")
    .select((eb) => [
      "accesorios.id",
      "accesorios.modelo",
      "accesorios.descripcion",
      "accesorios.precio_centimos",
      dayOf("accesorios.adquirido").as("adquirido"),
      dayOf("accesorios.retirado").as("retirado"),
      "accesorios.tipo_id",
      eb.ref("tipos_accesorio.nombre").as("tipo_nombre"),
      eb.ref("accesorios_fotos.guardada_en").as("foto_en"),
    ])
    .where("accesorios.cuenta_id", "=", accountId);
  if (id !== undefined) query = query.where("accesorios.id", "=", id);
  return (await query
    .orderBy("accesorios.modelo")
    .orderBy("accesorios.id")
    .execute()) as BaseRow[];
}

async function activitiesOf(
  db: Database,
  accountId: number,
  ids: number[],
): Promise<Map<number, Activity[]>> {
  const map = new Map<number, Activity[]>();
  if (!ids.length) return map;
  const rows = await db
    .selectFrom("accesorios_actividades")
    .innerJoin("accesorios", "accesorios.id", "accesorios_actividades.accesorio_id")
    .select(["accesorio_id", "actividad"])
    .where("accesorios.cuenta_id", "=", accountId)
    .where("accesorio_id", "in", ids)
    .execute();
  for (const row of rows) {
    const list = map.get(row.accesorio_id) ?? [];
    list.push(row.actividad);
    map.set(row.accesorio_id, list);
  }
  for (const [id, list] of map) map.set(id, sortedActivities(list));
  return map;
}

async function accessoryActivities(
  db: Database,
  accountId: number,
  id: number,
): Promise<Activity[]> {
  return (await activitiesOf(db, accountId, [id])).get(id) ?? [];
}

async function viewsForRows(
  db: Database,
  accountId: number,
  rows: BaseRow[],
): Promise<AccessoryView[]> {
  if (!rows.length) return [];
  const ids = rows.map((row) => row.id);
  const activities = await activitiesOf(db, accountId, ids);
  const usages = await usageOf(db, accountId, rows);
  const routeCounts = await db
    .selectFrom("rutas_accesorios")
    .select((eb) => ["accesorio_id", eb.fn.countAll().as("total")])
    .where("accesorio_id", "in", ids)
    .groupBy("accesorio_id")
    .execute();
  const routesByAccessory = new Map(
    routeCounts.map((row) => [row.accesorio_id, Number(row.total)]),
  );
  return rows.map((row) => ({
    id: row.id,
    modelo: row.modelo,
    descripcion: row.descripcion,
    precioCentimos: row.precio_centimos,
    adquirido: row.adquirido,
    retirado: row.retirado,
    tipo:
      row.tipo_id === null || row.tipo_nombre === null
        ? null
        : { id: row.tipo_id, nombre: row.tipo_nombre },
    actividades: activities.get(row.id) ?? [],
    fotoEn: row.foto_en ? row.foto_en.toISOString() : null,
    rutas: routesByAccessory.get(row.id) ?? 0,
    uso: usages.get(row.id) ?? emptyUsage(),
  }));
}

export async function listAccessories(
  db: Database,
  accountId: number,
): Promise<AccessoryView[]> {
  const views = await viewsForRows(db, accountId, await baseRows(db, accountId));
  return [
    ...views.filter((item) => item.retirado === null),
    ...views.filter((item) => item.retirado !== null),
  ];
}

export async function loadAccessory(
  db: Database,
  accountId: number,
  id: number,
): Promise<AccessoryView> {
  const rows = await baseRows(db, accountId, id);
  if (!rows.length) throw accessoryNotFound();
  return (await viewsForRows(db, accountId, rows))[0]!;
}

async function ownRow(db: Database, accountId: number, id: number): Promise<BaseRow> {
  const rows = await baseRows(db, accountId, id);
  if (!rows.length) throw accessoryNotFound();
  return rows[0]!;
}

async function resolveType(
  trx: Database,
  accountId: number,
  name: string | null,
): Promise<AccessoryTypeRef | null> {
  if (name === null) return null;
  const found = await trx
    .selectFrom("tipos_accesorio")
    .select(["id", "nombre"])
    .where("cuenta_id", "=", accountId)
    .where("nombre", "=", name)
    .executeTakeFirst();
  if (found) return found;
  const { insertId } = await trx
    .insertInto("tipos_accesorio")
    .values({ cuenta_id: accountId, nombre: name })
    .executeTakeFirstOrThrow();
  return { id: Number(insertId), nombre: name };
}

const sameSet = (left: readonly string[], right: readonly string[]) => {
  if (left.length !== right.length) return false;
  const set = new Set(left);
  return right.every((item) => set.has(item));
};

const sameActivitySet = (left: Activity[], right: Activity[]) =>
  sameSet(left as readonly string[], right as readonly string[]);

export async function createAccessory(
  trx: Database,
  accountId: number,
  input: z.infer<typeof createAccessoryBody>,
  now: Date,
  actor: Actor,
): Promise<AccessoryView> {
  const timeZone = await timeZoneOf(trx, accountId);
  if (input.adquirido > localDate(now, timeZone)) {
    throw validationError("adquirido", "La fecha de adquisición no puede ser posterior a hoy");
  }
  const count = await trx
    .selectFrom("accesorios")
    .select((eb) => eb.fn.countAll().as("total"))
    .where("cuenta_id", "=", accountId)
    .executeTakeFirstOrThrow();
  if (Number(count.total) >= MAX_ACCESSORIES) {
    throw new AppError(
      409,
      "TOO_MANY_ACCESSORIES",
      `Cada cuenta puede tener como máximo ${MAX_ACCESSORIES} accesorios`,
    );
  }

  const tipo = await resolveType(trx, accountId, input.tipo ?? null);
  const actividades = sortedActivities(input.actividades ?? []);
  let sustituidos: string[] = [];
  if (tipo && actividades.length) {
    const conflicts = await findConflicts(trx, accountId, {
      tipoId: tipo.id,
      actividades,
    });
    if (conflicts.length) {
      if (!input.sustituir) throw defaultInUse(conflicts);
      sustituidos = await applySubstitution(trx, conflicts);
    }
  }

  const { insertId } = await trx
    .insertInto("accesorios")
    .values({
      cuenta_id: accountId,
      tipo_id: tipo?.id ?? null,
      modelo: input.modelo,
      descripcion: input.descripcion ?? null,
      precio_centimos: input.precioCentimos,
      adquirido: input.adquirido,
      retirado: null,
      creado_en: now,
    })
    .executeTakeFirstOrThrow();
  const id = Number(insertId);
  if (actividades.length) {
    await trx
      .insertInto("accesorios_actividades")
      .values(actividades.map((actividad) => ({ accesorio_id: id, actividad })))
      .execute();
  }
  await record(trx, accountId, now, {
    tipo: "accesorio",
    suceso: "creado",
    actor,
    datos: { modelo: input.modelo, sustituidos },
  });
  return loadAccessory(trx, accountId, id);
}

export async function editAccessory(
  trx: Database,
  accountId: number,
  id: number,
  input: z.infer<typeof editAccessoryBody>,
  now: Date,
  actor: Actor,
): Promise<AccessoryView> {
  const current = await ownRow(trx, accountId, id);
  const timeZone = await timeZoneOf(trx, accountId);
  const today = localDate(now, timeZone);
  const currentActivities = await accessoryActivities(trx, accountId, id);

  const nextModelo = input.modelo ?? current.modelo;
  const nextPrecio = input.precioCentimos ?? current.precio_centimos;
  const nextAdquirido = input.adquirido ?? current.adquirido;
  const nextDescripcion =
    input.descripcion !== undefined ? input.descripcion : current.descripcion;
  const nextTipo =
    input.tipo !== undefined
      ? await resolveType(trx, accountId, input.tipo)
      : current.tipo_id === null || current.tipo_nombre === null
        ? null
        : { id: current.tipo_id, nombre: current.tipo_nombre };
  const nextActivities = sortedActivities(
    input.actividades !== undefined ? input.actividades : currentActivities,
  );

  if (nextAdquirido > today) {
    throw validationError("adquirido", "La fecha de adquisición no puede ser posterior a hoy");
  }
  if (current.retirado !== null && nextAdquirido > current.retirado) {
    throw validationError(
      "adquirido",
      "La fecha de adquisición no puede ser posterior a la fecha de retirada",
    );
  }
  if (current.retirado !== null && input.actividades !== undefined && nextActivities.length) {
    throw new AppError(
      409,
      "ACCESSORY_RETIRED",
      "El accesorio está retirado: reactívalo para usarlo por defecto",
    );
  }

  const typeChanged = nextTipo?.id !== current.tipo_id;
  const activitiesChanged = !sameActivitySet(currentActivities, nextActivities);
  let sustituidos: string[] = [];
  if ((typeChanged || activitiesChanged) && nextTipo && nextActivities.length) {
    const conflicts = await findConflicts(trx, accountId, {
      tipoId: nextTipo.id,
      actividades: nextActivities,
      excludeId: id,
    });
    if (conflicts.length) {
      if (!input.sustituir) throw defaultInUse(conflicts);
      sustituidos = await applySubstitution(trx, conflicts);
    }
  }

  const values: {
    modelo?: string;
    descripcion?: string | null;
    precio_centimos?: number;
    adquirido?: string;
    tipo_id?: number | null;
  } = {};
  if (nextModelo !== current.modelo) values.modelo = nextModelo;
  if (nextDescripcion !== current.descripcion) values.descripcion = nextDescripcion;
  if (nextPrecio !== current.precio_centimos) values.precio_centimos = nextPrecio;
  if (nextAdquirido !== current.adquirido) values.adquirido = nextAdquirido;
  if (typeChanged) values.tipo_id = nextTipo?.id ?? null;
  if (Object.keys(values).length) {
    await trx
      .updateTable("accesorios")
      .set(values)
      .where("id", "=", id)
      .where("cuenta_id", "=", accountId)
      .execute();
  }
  if (activitiesChanged) {
    await trx.deleteFrom("accesorios_actividades").where("accesorio_id", "=", id).execute();
    if (nextActivities.length) {
      await trx
        .insertInto("accesorios_actividades")
        .values(nextActivities.map((actividad) => ({ accesorio_id: id, actividad })))
        .execute();
    }
  }

  const cambios: Change[] = compareFields(
    {
      modelo: current.modelo,
      adquirido: current.adquirido,
      tipo: current.tipo_nombre,
      actividades: currentActivities,
    },
    {
      modelo: nextModelo,
      adquirido: nextAdquirido,
      tipo: nextTipo?.nombre ?? null,
      actividades: nextActivities,
    },
  );
  if (nextPrecio !== current.precio_centimos) cambios.push({ campo: "precio" });
  if (nextDescripcion !== current.descripcion) cambios.push({ campo: "descripcion" });

  if (cambios.length || sustituidos.length) {
    await record(trx, accountId, now, {
      tipo: "accesorio",
      suceso: "editado",
      actor,
      datos: { modelo: nextModelo, cambios, sustituidos },
    });
  }
  return loadAccessory(trx, accountId, id);
}

export async function retireAccessory(
  trx: Database,
  accountId: number,
  id: number,
  fecha: string,
  now: Date,
  actor: Actor,
): Promise<AccessoryView> {
  const current = await ownRow(trx, accountId, id);
  const timeZone = await timeZoneOf(trx, accountId);
  if (fecha < current.adquirido) {
    throw validationError(
      "fecha",
      "La fecha de retirada no puede ser anterior a la de adquisición",
    );
  }
  if (fecha > localDate(now, timeZone)) {
    throw validationError("fecha", "La fecha de retirada no puede ser posterior a hoy");
  }
  if (current.retirado === fecha) return loadAccessory(trx, accountId, id);
  await trx
    .updateTable("accesorios")
    .set({ retirado: fecha })
    .where("id", "=", id)
    .where("cuenta_id", "=", accountId)
    .execute();
  await trx.deleteFrom("accesorios_actividades").where("accesorio_id", "=", id).execute();
  await record(trx, accountId, now, {
    tipo: "accesorio",
    suceso: "retirado",
    actor,
    datos: { modelo: current.modelo, fecha },
  });
  return loadAccessory(trx, accountId, id);
}

export async function reactivateAccessory(
  trx: Database,
  accountId: number,
  id: number,
  now: Date,
  actor: Actor,
): Promise<AccessoryView> {
  const current = await ownRow(trx, accountId, id);
  if (current.retirado === null) return loadAccessory(trx, accountId, id);
  await trx
    .updateTable("accesorios")
    .set({ retirado: null })
    .where("id", "=", id)
    .where("cuenta_id", "=", accountId)
    .execute();
  await record(trx, accountId, now, {
    tipo: "accesorio",
    suceso: "reactivado",
    actor,
    datos: { modelo: current.modelo },
  });
  return loadAccessory(trx, accountId, id);
}

export async function deleteAccessory(
  trx: Database,
  accountId: number,
  id: number,
  now: Date,
  actor: Actor,
): Promise<void> {
  const current = await ownRow(trx, accountId, id);
  const row = await trx
    .selectFrom("rutas_accesorios")
    .select((eb) => eb.fn.countAll().as("total"))
    .where("accesorio_id", "=", id)
    .executeTakeFirstOrThrow();
  const rutas = Number(row.total);
  await trx
    .deleteFrom("accesorios")
    .where("id", "=", id)
    .where("cuenta_id", "=", accountId)
    .execute();
  await record(trx, accountId, now, {
    tipo: "accesorio",
    suceso: "eliminado",
    actor,
    datos: { modelo: current.modelo, rutas },
  });
}
