// Traducción de `nombreBaseSesion` de la app.
import type { Activity } from "../calculations/types.ts";

const REPLACEMENTS: Record<string, string> = {
  á: "a",
  é: "e",
  í: "i",
  ó: "o",
  ú: "u",
  ü: "u",
  ñ: "n",
  Á: "A",
  É: "E",
  Í: "I",
  Ó: "O",
  Ú: "U",
  Ü: "U",
  Ñ: "N",
};

/** Solo letras sin acento, números, puntos, guiones y guiones bajos. */
const ascii = (text: string) =>
  Array.from(text, (char) => REPLACEMENTS[char] ?? (/[A-Za-z0-9._-]/.test(char) ? char : "-"))
    .join("")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

/** Fecha y hora de una fecha en la zona horaria de la cuenta. */
export function localParts(instant: Date, timeZone: string) {
  const at = Temporal.Instant.fromEpochMilliseconds(instant.getTime()).toZonedDateTimeISO(timeZone);
  const two = (value: number) => String(value).padStart(2, "0");
  return {
    year: String(at.year),
    month: at.month,
    day: at.day,
    monthText: two(at.month),
    dayText: two(at.day),
    hour: two(at.hour),
    minute: two(at.minute),
  };
}

/** Sin extensión. */
export function baseName(start: Date, timeZone: string, activity: Activity, id: string): string {
  const { year, monthText, dayText, hour, minute } = localParts(start, timeZone);
  const mark = `${year}${monthText}${dayText}_${hour}${minute}`;
  return `tolochatracks_${mark}_${ascii(activity)}_${ascii(id)}`;
}
