// Accesorios usados por defecto: conflictos y los que tocan a una ruta.
import { type Activity } from "../calculations/types.ts";
import type { Database } from "../db/database.ts";
import { AppError, type ErrorDetail } from "../errors.ts";
import { localDate } from "../tracks/dates.ts";
import { sql } from "kysely";
import { timeZoneOf } from "./common.ts";

export interface Conflict {
  accesorioId: number;
  modelo: string;
  actividad: Activity;
}

/** Los del mismo tipo, no retirados, que ya son por defecto en alguna de esas actividades. */
export async function findConflicts(
  trx: Database,
  accountId: number,
  {
    tipoId,
    actividades,
    excludeId,
  }: { tipoId: number | null; actividades: Activity[]; excludeId?: number | undefined },
): Promise<Conflict[]> {
  if (tipoId === null || !actividades.length) return [];
  let query = trx
    .selectFrom("accesorios")
    .innerJoin("accesorios_actividades", "accesorios_actividades.accesorio_id", "accesorios.id")
    .select([
      "accesorios.id as accesorio_id",
      "accesorios.modelo",
      "accesorios_actividades.actividad",
    ])
    .where("accesorios.cuenta_id", "=", accountId)
    .where("accesorios.tipo_id", "=", tipoId)
    .where("accesorios.retirado", "is", null)
    .where("accesorios_actividades.actividad", "in", actividades);
  if (excludeId !== undefined) query = query.where("accesorios.id", "!=", excludeId);
  const rows = await query
    .orderBy("accesorios.modelo")
    .orderBy("accesorios.id")
    .orderBy("accesorios_actividades.actividad")
    .execute();
  return rows.map((row) => ({
    accesorioId: row.accesorio_id,
    modelo: row.modelo,
    actividad: row.actividad,
  }));
}

export const defaultInUse = (conflicts: Conflict[]) =>
  new AppError(
    409,
    "DEFAULT_IN_USE",
    "Otro accesorio del mismo tipo ya es por defecto en esa actividad. Confirma para sustituirlo",
    conflicts.map(
      (conflict): ErrorDetail => ({
        field: "sustituir",
        message: `«${conflict.modelo}» ya es por defecto para ${conflict.actividad}`,
      }),
    ),
  );

/** Quita al otro solo las actividades en conflicto. Devuelve los modelos afectados. */
export async function applySubstitution(
  trx: Database,
  conflicts: Conflict[],
): Promise<string[]> {
  const models: string[] = [];
  for (const conflict of conflicts) {
    await trx
      .deleteFrom("accesorios_actividades")
      .where("accesorio_id", "=", conflict.accesorioId)
      .where("actividad", "=", conflict.actividad)
      .execute();
    if (!models.includes(conflict.modelo)) models.push(conflict.modelo);
  }
  return models;
}

/** Los no retirados, con esa actividad y adquiridos el día de la ruta o antes. */
export async function defaultsFor(
  trx: Database,
  accountId: number,
  actividad: Activity,
  inicio: Date,
): Promise<{ id: number; modelo: string }[]> {
  const timeZone = await timeZoneOf(trx, accountId);
  const day = localDate(inicio, timeZone);
  return trx
    .selectFrom("accesorios")
    .innerJoin("accesorios_actividades", "accesorios_actividades.accesorio_id", "accesorios.id")
    .select(["accesorios.id", "accesorios.modelo"])
    .where("accesorios.cuenta_id", "=", accountId)
    .where("accesorios.retirado", "is", null)
    .where("accesorios_actividades.actividad", "=", actividad)
    .where(
      sql<boolean>`date_format(${sql.ref("accesorios.adquirido")}, '%Y-%m-%d') <= ${day}`,
    )
    .orderBy("accesorios.modelo")
    .orderBy("accesorios.id")
    .execute();
}
