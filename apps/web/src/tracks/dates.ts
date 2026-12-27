// Fechas `AAAA-MM-DD` y meses `AAAA-MM`, sin horas. Con `Date` en UTC, porque no
// todos los navegadores tienen `Temporal`.
import { zonedParts } from "./format.ts";

const MONTH_NAMES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

const two = (value: number) => String(value).padStart(2, "0");
const date = (year: number, month: number, day: number) => `${year}-${two(month)}-${two(day)}`;
const daysIn = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** Una fecha que existe, desde el año 1000. */
export function isDate(text: string): boolean {
  const match = /^([1-9]\d{3})-(\d\d)-(\d\d)$/.exec(text);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  return month >= 1 && month <= 12 && day >= 1 && day <= daysIn(year, month);
}

export const isMonth = (text: string) => /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(text);

export function thisMonth(now: Date, timeZone: string) {
  const { year, month } = zonedParts(now, timeZone);
  return { from: date(year, month, 1), to: date(year, month, daysIn(year, month)) };
}

export function thisYear(now: Date, timeZone: string) {
  const { year } = zonedParts(now, timeZone);
  return { from: date(year, 1, 1), to: date(year, 12, 31) };
}

const parts = (month: string) => month.split("-").map(Number) as [number, number];

export function addMonths(month: string, count: number): string {
  const [year, number] = parts(month);
  const total = year * 12 + number - 1 + count;
  const next = `${Math.floor(total / 12)}-${two((total % 12) + 1)}`;
  return isMonth(next) ? next : month;
}

/** Los días del mes y los huecos anteriores, en semanas de lunes a domingo. */
export function monthGrid(month: string) {
  const [year, number] = parts(month);
  const offset = (new Date(Date.UTC(year, number - 1, 1)).getUTCDay() + 6) % 7;
  const cells: (string | null)[] = [
    ...Array<null>(offset).fill(null),
    ...Array.from({ length: daysIn(year, number) }, (_, i) => date(year, number, i + 1)),
  ];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

/** «Mayo de 2026». */
export function monthName(month: string): string {
  const [year, number] = parts(month);
  const name = MONTH_NAMES[number - 1]!;
  return `${name[0]!.toUpperCase()}${name.slice(1)} de ${year}`;
}

/** «2 de mayo de 2026». */
export function longDate(day: string): string {
  const [year, month, number] = day.split("-").map(Number) as [number, number, number];
  return `${number} de ${MONTH_NAMES[month - 1]} de ${year}`;
}

export const isYear = (text: string) => /^[1-9]\d{3}$/.test(text);

export function addYears(year: string, count: number): string {
  const next = String(Number(year) + count);
  return isYear(next) ? next : year;
}

/**
 * El mes que se abre al pasar de la vista anual a la mensual: el que se estaba
 * viendo si es de ese año; si no, el último con rutas o, si no hay, enero.
 */
export function monthToOpen(asked: string | null, year: string, days: readonly string[]): string {
  if (asked !== null && isMonth(asked) && asked.startsWith(`${year}-`)) return asked;
  const last = [...days].sort().at(-1);
  return last ? last.slice(0, 7) : `${year}-01`;
}
