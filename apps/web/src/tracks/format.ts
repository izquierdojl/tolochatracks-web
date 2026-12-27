// Los mismos formatos que `formato.dart` de la app.
export const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const NONE = "—";

const decimal = (value: number, digits: number) => value.toFixed(digits).replace(".", ",");
const two = (value: number) => String(value).padStart(2, "0");

function distance(meters: number, digits: number): string {
  if (!Number.isFinite(meters) || meters < 0) return NONE;
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${decimal(meters / 1000, digits)} km`;
}

export const formatDistance = (meters: number) => distance(meters, 2);
export const formatDistanceShort = (meters: number) => distance(meters, 1);

/** Siempre en kilómetros y sin unidad, para donde no cabe. */
export function formatKilometers(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return NONE;
  if (meters === 0) return "0";
  return meters < 50 ? "<0,1" : decimal(meters / 1000, 1);
}

export function formatDuration(seconds: number): string {
  const total = Math.trunc(seconds);
  const hours = Math.floor(total / 3600);
  const rest = `${two(Math.floor(total / 60) % 60)}:${two(total % 60)}`;
  return hours > 0 ? `${hours}:${rest}` : rest;
}

/** Minutos y segundos por kilómetro, a partir de metros por segundo. */
export function formatPaceShort(speed: number | null): string {
  if (speed === null || !Number.isFinite(speed) || speed <= 0.05) return NONE;
  const secondsPerKm = 1000 / speed;
  if (secondsPerKm > 359999) return NONE;
  const millis = Math.round(secondsPerKm * 1000);
  return `${Math.trunc(millis / 60_000)}:${two(Math.trunc(millis / 1000) % 60)}`;
}

export function formatPace(speed: number | null): string {
  const short = formatPaceShort(speed);
  return short === NONE ? short : `${short} /km`;
}

export function formatSpeedShort(speed: number | null): string {
  if (speed === null || !Number.isFinite(speed) || speed < 0) return NONE;
  return decimal(speed * 3.6, 1);
}

export function formatSpeed(speed: number | null): string {
  const short = formatSpeedShort(speed);
  return short === NONE ? short : `${short} km/h`;
}

/** Desnivel: siempre positivo. */
export const formatElevation = (meters: number) =>
  Number.isFinite(meters) ? `${Math.round(meters)} m` : NONE;

export const formatMetersShort = (meters: number | null) =>
  meters === null || !Number.isFinite(meters) ? NONE : decimal(meters, 0);

/** Altitud. */
export function formatMeters(meters: number | null): string {
  const short = formatMetersShort(meters);
  return short === NONE ? short : `${short} m`;
}

export type SplitMode = "distancia" | "tiempo";

/** `step` en metros o en segundos, según el modo. */
export interface SplitConfig {
  mode: SplitMode;
  step: number;
}

function hoursAndMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  const hours = `${Math.trunc(minutes / 60)} h`;
  return rest === 0 ? hours : `${hours} ${rest}`;
}

/** El paso de los parciales, como se ofrece al elegirlo. */
export function stepLabel({ mode, step }: SplitConfig): string {
  if (mode === "tiempo") return hoursAndMinutes(Math.trunc(step / 60));
  return step >= 1000 ? `${Math.trunc(step / 1000)} km` : `${step} m`;
}

/** Nombre de cada parcial. */
export function splitLabel({ mode, step }: SplitConfig, number: number, complete = true): string {
  if (!complete) return "Final";
  if (mode === "tiempo") return hoursAndMinutes(number * Math.trunc(step / 60));
  const meters = number * step;
  if (step % 1000 === 0) return `Km ${Math.trunc(meters / 1000)}`;
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `Km ${decimal(meters / 1000, 1)}`;
}

/** Las partes de un instante en la zona horaria de la cuenta, no en la del navegador. */
export function zonedParts(instant: string | Date, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(instant))
      .map((part) => [part.type, part.value]),
  );
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    time: `${parts.hour}:${parts.minute}`,
  };
}

export function formatDateTime(instant: string, timeZone: string): string {
  const { day, month, year, time } = zonedParts(instant, timeZone);
  return `${day} ${MONTHS[month - 1]} ${year} · ${time}`;
}

export const formatTime = (instant: string, timeZone: string) =>
  zonedParts(instant, timeZone).time;

/** Cabecera de los grupos del historial: «May 2026». */
export function formatMonthGroup(instant: string, timeZone: string): string {
  const { month, year } = zonedParts(instant, timeZone);
  const name = MONTHS[month - 1]!;
  return `${name[0]!.toUpperCase()}${name.slice(1)} ${year}`;
}
