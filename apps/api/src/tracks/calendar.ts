// Un mes del historial: los días con rutas, repartidos en la zona de la cuenta.
import { ACTIVITIES, type Activity } from "../calculations/types.ts";
import type { Database } from "../db/database.ts";
import { localDate, monthRange } from "./dates.ts";
import { filtered, totals } from "./list.ts";

export interface CalendarRequest {
  /** `AAAA-MM`. Sin él, el de la ruta más reciente o, si no hay, el actual. */
  month?: string | undefined;
  activity?: Activity | undefined;
  text?: string | undefined;
  tags?: number[] | undefined;
  timeZone: string;
  now: Date;
}

async function latestMonth(db: Database, accountId: number, request: CalendarRequest) {
  const { activity, text, tags } = request;
  const latest = await filtered(db, accountId, { activity, text, tags })
    .select("inicio")
    .orderBy("inicio", "desc")
    .limit(1)
    .executeTakeFirst();
  return localDate(latest?.inicio ?? request.now, request.timeZone).slice(0, 7);
}

export async function calendar(db: Database, accountId: number, request: CalendarRequest) {
  const month = request.month ?? (await latestMonth(db, accountId, request));
  const { activity, text, tags } = request;
  const filter = { activity, text, tags, range: monthRange(month, request.timeZone) };
  const rows = await filtered(db, accountId, filter)
    .select(["actividad", "inicio", "distancia"])
    .orderBy("inicio")
    .execute();

  const days = new Map<string, { rutas: number; actividades: Set<Activity>; distancia: number }>();
  for (const row of rows) {
    const date = localDate(row.inicio, request.timeZone);
    const day = days.get(date) ?? { rutas: 0, actividades: new Set(), distancia: 0 };
    day.rutas += 1;
    day.actividades.add(row.actividad);
    day.distancia += row.distancia;
    days.set(date, day);
  }
  return {
    mes: month,
    dias: [...days].map(([fecha, day]) => ({
      fecha,
      rutas: day.rutas,
      actividades: ACTIVITIES.filter((activity) => day.actividades.has(activity)),
      distanciaMetros: day.distancia,
    })),
    totales: await totals(db, accountId, filter),
  };
}
