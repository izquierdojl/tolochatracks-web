// El panel: lo que guarda la dirección, los periodos, sus textos y el reparto.
// Las fechas son `AAAA-MM-DD`, calculadas con `Date` en UTC.
import { ACTIVITIES, type Activity, usesPace } from "./activities.ts";
import { isDate, monthName } from "./dates.ts";
import { readFilters } from "./filters.ts";
import {
  formatDistanceShort,
  formatDuration,
  formatElevation,
  formatPace,
  formatSpeed,
  MONTHS,
} from "./format.ts";

export const PERIODS = [
  ["semana", "Semana"],
  ["mes", "Mes"],
  ["anual", "Año"],
] as const;
export type Period = (typeof PERIODS)[number][0];

export const METRICS = [
  ["rutas", "Rutas"],
  ["distancia", "Distancia"],
  ["tiempo", "Tiempo"],
  ["desnivel", "Desnivel"],
  ["media", "Media"],
] as const;
export type Metric = (typeof METRICS)[number][0];

/** Las que admite la API. */
const FIRST_DATE = "1000-01-06";
const LAST_DATE = "9999-12-26";

const valid = (date: string) => isDate(date) && date >= FIRST_DATE && date <= LAST_DATE;

/** Lo que pide la dirección; cada valor que no vale se ignora por separado. */
export function readOverview(params: URLSearchParams, today: string) {
  const period = PERIODS.find(([value]) => value === params.get("periodo"))?.[0] ?? "mes";
  const asked = params.get("fecha");
  const date = asked !== null && valid(asked) ? asked : today;
  const { activity, tags } = readFilters(params);
  const chosen = METRICS.find(([value]) => value === params.get("cifra"))?.[0] ?? "distancia";
  // La media solo existe con una actividad.
  const metric: Metric = chosen === "media" && !activity ? "distancia" : chosen;
  return { period, date, metric, activity, tags };
}

const utc = (date: string) => new Date(`${date}T00:00:00Z`);
const iso = (date: Date) => date.toISOString().slice(0, 10);
const addDays = (date: Date, days: number) => new Date(date.getTime() + days * 86_400_000);

/** Primer y último día de la semana, el mes o el año que contiene la fecha. */
export function periodBounds(period: Period, date: string): { from: string; to: string } {
  const day = utc(date);
  const year = day.getUTCFullYear();
  const month = day.getUTCMonth();
  if (period === "semana") {
    const monday = addDays(day, -((day.getUTCDay() + 6) % 7));
    return { from: iso(monday), to: iso(addDays(monday, 6)) };
  }
  if (period === "mes") {
    const last = new Date(Date.UTC(year, month + 1, 0));
    return { from: iso(new Date(Date.UTC(year, month, 1))), to: iso(last) };
  }
  return { from: `${year}-01-01`, to: `${year}-12-31` };
}

/** El primer día del periodo anterior (-1) o siguiente (1); en los límites, la misma fecha. */
export function shiftPeriod(period: Period, date: string, count: -1 | 1): string {
  const { from, to } = periodBounds(period, date);
  const outside = addDays(utc(count < 0 ? from : to), count);
  // Fuera de los años de cuatro cifras la fecha ya no se puede escribir.
  if (outside.getUTCFullYear() < 1000 || outside.getUTCFullYear() > 9999) return date;
  const next = periodBounds(period, iso(outside)).from;
  // El mes y el año de la primera fecha empiezan antes que ella.
  const first = next < FIRST_DATE && iso(outside) >= FIRST_DATE ? FIRST_DATE : next;
  return valid(first) ? first : date;
}

/** «21–27 dic 2026», «28 dic 2026 – 3 ene 2027», «Diciembre de 2026» o «2026». */
export function periodTitle(period: Period, date: string): string {
  const { from, to } = periodBounds(period, date);
  if (period === "mes") return monthName(from.slice(0, 7));
  if (period === "anual") return from.slice(0, 4);
  const parts = (day: string) => {
    const value = utc(day);
    return [value.getUTCDate(), MONTHS[value.getUTCMonth()]!, value.getUTCFullYear()] as const;
  };
  const [first, firstMonth, firstYear] = parts(from);
  const [last, lastMonth, lastYear] = parts(to);
  const end = `${last} ${lastMonth} ${lastYear}`;
  if (firstYear !== lastYear) return `${first} ${firstMonth} ${firstYear} – ${end}`;
  if (firstMonth !== lastMonth) return `${first} ${firstMonth} – ${end}`;
  return `${first}–${end}`;
}

export interface Figures {
  rutas: number;
  distanciaMetros: number;
  tiempoActivoSegundos: number;
  desnivelPositivoMetros: number | null;
  rutasSinAltitud: number;
  velocidadMedia: number | null;
}

export const elevation = (meters: number | null) =>
  meters === null ? "—" : formatElevation(meters);

export const speedLabel = (activity: Activity) =>
  usesPace(activity) ? "Ritmo medio" : "Velocidad media";

export const formatAverage = (activity: Activity, speed: number | null) =>
  usesPace(activity) ? formatPace(speed) : formatSpeed(speed);

/** Las cinco cifras escritas. La media, solo con su actividad. */
export function formatFigures(figures: Figures, activity?: Activity): [string, string][] {
  return [
    ["Rutas", String(figures.rutas)],
    ["Distancia", formatDistanceShort(figures.distanciaMetros)],
    ["Tiempo", formatDuration(figures.tiempoActivoSegundos)],
    ["Desnivel positivo", elevation(figures.desnivelPositivoMetros)],
    ...(activity
      ? [[speedLabel(activity), formatAverage(activity, figures.velocidadMedia)] as [string, string]]
      : []),
  ];
}

export function missingAltitude({ rutas, rutasSinAltitud }: Figures): string | undefined {
  if (!rutasSinAltitud) return undefined;
  return `${rutasSinAltitud} de ${rutas} ${rutas === 1 ? "ruta" : "rutas"} sin altitud`;
}

/** La cifra del reparto: con la media se compara la distancia, que sí se suma. */
export const shareMetric = (metric: Metric) => (metric === "media" ? "distancia" : metric);

const AMOUNTS = {
  rutas: (f: Figures) => f.rutas,
  distancia: (f: Figures) => f.distanciaMetros,
  tiempo: (f: Figures) => f.tiempoActivoSegundos,
  desnivel: (f: Figures) => f.desnivelPositivoMetros,
};

/** De mayor a menor y, si empatan, en el orden de las actividades. Con su porcentaje. */
export function distribution<Item extends Figures & { actividad: Activity }>(
  items: Item[],
  metric: Metric,
): (Item & { share: number | null })[] {
  const amount = AMOUNTS[shareMetric(metric)];
  const total = items.reduce((sum, item) => sum + (amount(item) ?? 0), 0);
  return [...items]
    .sort(
      (a, b) =>
        (amount(b) ?? -1) - (amount(a) ?? -1) ||
        ACTIVITIES.indexOf(a.actividad) - ACTIVITIES.indexOf(b.actividad),
    )
    .map((item) => {
      const value = amount(item);
      return { ...item, share: value === null || total === 0 ? null : (value / total) * 100 };
    });
}

export const formatShare = (share: number | null) =>
  share === null ? "—" : `${Math.round(share)} %`;
