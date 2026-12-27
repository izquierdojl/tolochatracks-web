// Un mes o un año del historial: los días con rutas, repartidos en la zona de la cuenta.
import { ACTIVITIES, type Activity } from "../calculations/types.ts";
import type { Database } from "../db/database.ts";
import { dayRange, localDate, monthRange } from "./dates.ts";
import { type Filter, filtered, totals } from "./list.ts";

interface DaysRequest {
  activity?: Activity | undefined;
  text?: string | undefined;
  tags?: number[] | undefined;
  timeZone: string;
  now: Date;
}

export interface CalendarRequest extends DaysRequest {
  /** `AAAA-MM`. Sin él, el de la ruta más reciente o, si no hay, el actual. */
  month?: string | undefined;
}

export interface YearRequest extends DaysRequest {
  /** `AAAA`. Sin él, con la misma regla que el mes. */
  year?: string | undefined;
}

/** El día de la ruta más reciente que cumple el filtro o, si no hay, hoy. */
async function latestDay(db: Database, accountId: number, request: DaysRequest) {
  const { activity, text, tags } = request;
  const latest = await filtered(db, accountId, { activity, text, tags })
    .select("inicio")
    .orderBy("inicio", "desc")
    .limit(1)
    .executeTakeFirst();
  return localDate(latest?.inicio ?? request.now, request.timeZone);
}

async function daysWithRoutes(db: Database, accountId: number, filter: Filter, timeZone: string) {
  const rows = await filtered(db, accountId, filter)
    .select(["actividad", "inicio", "distancia"])
    .orderBy("inicio")
    .execute();

  const days = new Map<string, { rutas: number; actividades: Set<Activity>; distancia: number }>();
  for (const row of rows) {
    const date = localDate(row.inicio, timeZone);
    const day = days.get(date) ?? { rutas: 0, actividades: new Set(), distancia: 0 };
    day.rutas += 1;
    day.actividades.add(row.actividad);
    day.distancia += row.distancia;
    days.set(date, day);
  }
  return {
    dias: [...days].map(([fecha, day]) => ({
      fecha,
      rutas: day.rutas,
      actividades: ACTIVITIES.filter((activity) => day.actividades.has(activity)),
      distanciaMetros: day.distancia,
    })),
    totales: await totals(db, accountId, filter),
  };
}

export async function calendar(db: Database, accountId: number, request: CalendarRequest) {
  const month = request.month ?? (await latestDay(db, accountId, request)).slice(0, 7);
  const { activity, text, tags, timeZone } = request;
  const filter = { activity, text, tags, range: monthRange(month, timeZone) };
  return { mes: month, ...(await daysWithRoutes(db, accountId, filter, timeZone)) };
}

export async function yearCalendar(db: Database, accountId: number, request: YearRequest) {
  const year = request.year ?? (await latestDay(db, accountId, request)).slice(0, 4);
  const { activity, text, tags, timeZone } = request;
  const range = dayRange(`${year}-01-01`, `${year}-12-31`, timeZone);
  const filter = { activity, text, tags, range };
  return { anio: year, ...(await daysWithRoutes(db, accountId, filter, timeZone)) };
}
