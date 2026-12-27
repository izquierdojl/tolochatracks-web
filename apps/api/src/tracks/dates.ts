// Días y meses de la cuenta convertidos en instantes. Se hace aquí y no en
// MariaDB, que necesitaría las tablas de zonas horarias.

/** Lo que admite una columna `datetime`. */
const MIN_MS = Date.UTC(1000, 0, 1);
const MAX_MS = Date.UTC(9999, 11, 31, 23, 59, 59, 999);

/** Desde `since`, incluido, hasta `before`, excluido. */
export interface Range {
  since?: Date;
  before?: Date;
}

/** Primer instante del día, también si ese día no tiene medianoche. */
function startOfDay(date: Temporal.PlainDate, timeZone: string): Date {
  const millis = date.toZonedDateTime(timeZone).epochMilliseconds;
  return new Date(Math.min(Math.max(millis, MIN_MS), MAX_MS));
}

/** Ambas fechas, `AAAA-MM-DD`, incluidas. */
export function dayRange(
  from: string | undefined,
  to: string | undefined,
  timeZone: string,
): Range {
  const range: Range = {};
  if (from !== undefined) range.since = startOfDay(Temporal.PlainDate.from(from), timeZone);
  if (to !== undefined) {
    range.before = startOfDay(Temporal.PlainDate.from(to).add({ days: 1 }), timeZone);
  }
  return range;
}

/** `month` es `AAAA-MM`. */
export function monthRange(month: string, timeZone: string): Required<Range> {
  const first = Temporal.PlainDate.from(`${month}-01`);
  return {
    since: startOfDay(first, timeZone),
    before: startOfDay(first.add({ months: 1 }), timeZone),
  };
}

/** El día, `AAAA-MM-DD`, de un instante en la zona horaria de la cuenta. */
export function localDate(instant: Date, timeZone: string): string {
  return Temporal.Instant.fromEpochMilliseconds(instant.getTime())
    .toZonedDateTimeISO(timeZone)
    .toPlainDate()
    .toString();
}

export const PERIODS = ["semana", "mes", "anual"] as const;
export type Period = (typeof PERIODS)[number];

export interface PeriodDays {
  /** Primer y último día, `AAAA-MM-DD`, incluidos. */
  from: string;
  to: string;
  /** El primer día de cada tramo: cada día o, en el año, cada mes. */
  parts: string[];
}

/** La semana (de lunes a domingo), el mes o el año que contiene la fecha. */
export function periodDays(period: Period, date: string): PeriodDays {
  const day = Temporal.PlainDate.from(date);
  let first: Temporal.PlainDate;
  let count: number;
  if (period === "semana") {
    first = day.subtract({ days: day.dayOfWeek - 1 });
    count = 7;
  } else if (period === "mes") {
    first = day.with({ day: 1 });
    count = day.daysInMonth;
  } else {
    first = day.with({ month: 1, day: 1 });
    count = 12;
  }
  const step = period === "anual" ? { months: 1 } : { days: 1 };
  const parts = [first];
  while (parts.length < count) parts.push(parts[parts.length - 1]!.add(step));
  const last = parts[parts.length - 1]!;
  const to = period === "anual" ? last.with({ day: 31 }) : last;
  return { from: first.toString(), to: to.toString(), parts: parts.map((part) => part.toString()) };
}
