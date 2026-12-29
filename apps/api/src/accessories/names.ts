// Límites y limpieza de los textos de los accesorios. Funciones puras.
import { cleanName, cleanNotes, length } from "../tags/names.ts";

export const MAX_MODEL_LENGTH = 100;
export const MAX_DESCRIPTION_LENGTH = 1000;
export const MAX_TYPE_LENGTH = 40;
export const MAX_ACCESSORIES = 200;
/** 100.000 € en céntimos. */
export const MAX_PRICE_CENTIMOS = 10_000_000;
export const MAX_PHOTO_SIDE = 1024;
export const MAX_PHOTO_BYTES = 512 * 1024;

export const cleanModel = cleanName;
export const cleanDescription = cleanNotes;
export const cleanType = (text: string) => cleanName(text).replace(/\s+/g, " ");

export const isModel = (text: string) => {
  const value = length(cleanModel(text));
  return value >= 1 && value <= MAX_MODEL_LENGTH;
};

export const isDescription = (text: string) =>
  length(cleanDescription(text)) <= MAX_DESCRIPTION_LENGTH;

export const isType = (text: string) => {
  const value = length(cleanType(text));
  return value >= 1 && value <= MAX_TYPE_LENGTH;
};

/** Día `AAAA-MM-DD` real, con año de cuatro cifras. */
export function isDay(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number(text.slice(0, 4)) < 1000) return false;
  try {
    return Temporal.PlainDate.from(text).toString() === text;
  } catch {
    return false;
  }
}
