// Las mejores marcas de todo el historial. No abren ningún trazado.
import type { Database } from "../db/database.ts";
import { type Filter, filtered } from "./list.ts";

const MEASURES = {
  distancia: { column: "distancia", toUnit: 1 },
  tiempoActivo: { column: "tiempo_activo_ms", toUnit: 1 / 1000 },
  desnivelPositivo: { column: "desnivel_positivo", toUnit: 1 },
} as const;

type Measure = keyof typeof MEASURES;

/** La de mayor valor; si empatan, la que empezó antes. */
async function record(db: Database, accountId: number, filter: Filter, measure: Measure) {
  const { column, toUnit } = MEASURES[measure];
  let query = filtered(db, accountId, filter).where(column, ">", 0);
  // Sin altitud no compite por el desnivel.
  if (measure === "desnivelPositivo") query = query.where("altitud_minima", "is not", null);
  const row = await query
    .select(["id", "nombre", "actividad", "inicio", `${column} as valor`])
    .orderBy(column, "desc")
    .orderBy("inicio")
    .orderBy("id")
    .limit(1)
    .executeTakeFirst();
  if (!row) return null;
  const { valor, id, nombre, actividad, inicio } = row;
  return {
    valor: valor * toUnit,
    ruta: { id, nombre, actividad, inicio: inicio.toISOString() },
  };
}

export async function records(
  db: Database,
  accountId: number,
  filter: Pick<Filter, "activity" | "tags">,
) {
  return {
    distancia: await record(db, accountId, filter, "distancia"),
    tiempoActivo: await record(db, accountId, filter, "tiempoActivo"),
    desnivelPositivo: await record(db, accountId, filter, "desnivelPositivo"),
  };
}
