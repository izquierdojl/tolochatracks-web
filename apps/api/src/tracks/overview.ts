// Las sumas de un periodo: totales, tramos y reparto por actividad. No abren
// ningún trazado. Se hacen aquí y no con `GROUP BY` por día local, que
// necesitaría las tablas de zonas horarias en MariaDB.
import { ACTIVITIES, type Activity } from "../calculations/types.ts";
import type { Database } from "../db/database.ts";
import { dayRange, localDate, type Period, periodDays } from "./dates.ts";
import { filtered } from "./list.ts";
import { visibleRoutes } from "./scope.ts";

export interface OverviewRow {
  actividad: Activity;
  inicio: Date;
  distancia: number;
  tiempo_activo_ms: number;
  desnivel_positivo: number;
  /** Nula si ningún punto válido tiene altitud. */
  altitud_minima: number | null;
}

export interface Figures {
  rutas: number;
  distanciaMetros: number;
  tiempoActivoSegundos: number;
  desnivelPositivoMetros: number | null;
  rutasSinAltitud: number;
  velocidadMedia: number | null;
}

function figures(rows: OverviewRow[], withSpeed: boolean): Figures {
  let distance = 0;
  let time = 0;
  let gain = 0;
  let flat = 0;
  for (const row of rows) {
    distance += row.distancia;
    time += row.tiempo_activo_ms;
    if (row.altitud_minima === null) flat += 1;
    else gain += row.desnivel_positivo;
  }
  const seconds = time / 1000;
  return {
    rutas: rows.length,
    distanciaMetros: distance,
    tiempoActivoSegundos: seconds,
    desnivelPositivoMetros: rows.length > 0 && flat === rows.length ? null : gain,
    rutasSinAltitud: flat,
    // La distancia sumada entre el tiempo sumado, no la media de las medias.
    velocidadMedia: withSpeed && seconds > 0 ? distance / seconds : null,
  };
}

/**
 * Las filas son las del periodo, de todas las actividades: el reparto las usa
 * todas; los totales y los tramos, solo las de la elegida.
 */
export function summarize(
  rows: OverviewRow[],
  {
    activity,
    period,
    parts,
    timeZone,
  }: { activity?: Activity | undefined; period: Period; parts: string[]; timeZone: string },
) {
  const chosen = activity ? rows.filter((row) => row.actividad === activity) : rows;
  const byPart = new Map<string, OverviewRow[]>(parts.map((part) => [part, []]));
  for (const row of chosen) {
    const date = localDate(row.inicio, timeZone);
    byPart.get(period === "anual" ? `${date.slice(0, 7)}-01` : date)?.push(row);
  }
  const speed = activity !== undefined;
  return {
    totales: figures(chosen, speed),
    tramos: parts.map((desde) => ({ desde, ...figures(byPart.get(desde)!, speed) })),
    actividades: ACTIVITIES.flatMap((actividad) => {
      const own = rows.filter((row) => row.actividad === actividad);
      return own.length ? [{ actividad, ...figures(own, true) }] : [];
    }),
  };
}

export interface OverviewRequest {
  period: Period;
  /** `AAAA-MM-DD`. Sin ella, hoy en la zona horaria de la cuenta. */
  date?: string | undefined;
  activity?: Activity | undefined;
  tags?: number[] | undefined;
  timeZone: string;
  now: Date;
}

export async function overview(db: Database, accountId: number, request: OverviewRequest) {
  const { period, activity, tags, timeZone } = request;
  const days = periodDays(period, request.date ?? localDate(request.now, timeZone));
  const range = dayRange(days.from, days.to, timeZone);
  // Sin la actividad: el reparto la ignora.
  const rows = await filtered(db, accountId, { range, tags })
    .select([
      "actividad",
      "inicio",
      "distancia",
      "tiempo_activo_ms",
      "desnivel_positivo",
      "altitud_minima",
    ])
    .execute();
  // Para distinguir la cuenta sin rutas, el periodo vacío y los filtros sin resultados.
  const unfiltered = await visibleRoutes(db, accountId)
    .select((eb) => [
      eb.fn.countAll().as("cuenta"),
      eb.fn
        .sum(
          eb
            .case()
            .when(eb.and([eb("inicio", ">=", range.since!), eb("inicio", "<", range.before!)]))
            .then(1)
            .else(0)
            .end(),
        )
        .as("periodo"),
    ])
    .executeTakeFirstOrThrow();
  return {
    periodo: period,
    desde: days.from,
    hasta: days.to,
    ...summarize(rows, { activity, period, parts: days.parts, timeZone }),
    sinFiltros: { cuenta: Number(unfiltered.cuenta), periodo: Number(unfiltered.periodo ?? 0) },
  };
}
