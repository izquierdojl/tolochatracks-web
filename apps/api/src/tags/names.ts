// Normalización y límites de los textos que escribe la persona. Funciones puras.

export const MAX_NAME_LENGTH = 200;
export const MAX_NOTES_LENGTH = 5000;
export const MAX_TAG_LENGTH = 40;
export const MAX_ROUTE_TAGS = 20;

/** En caracteres Unicode, no en unidades UTF-16. */
export const length = (text: string) => [...text].length;

/**
 * Sin caracteres de control. En nombres y etiquetas, tabuladores y saltos de línea
 * pasan a ser un espacio para no juntar palabras; las notas los conservan.
 */
const BREAKS = /[\t\n\r]+/g;
const CONTROL = /\p{Cc}/gu;
const CONTROL_IN_NOTES = /(?![\t\n])\p{Cc}/gu;

const base = (text: string) => text.normalize("NFC").replace(/\r\n/g, "\n");

export const cleanName = (text: string) => base(text).replace(BREAKS, " ").replace(CONTROL, "").trim();

export const cleanNotes = (text: string) => base(text).replace(CONTROL_IN_NOTES, "").trim();

export const cleanTag = (text: string) => cleanName(text).replace(/\s+/g, " ");

/** Las comas separan las palabras clave del GPX. */
export const isTag = (tag: string) =>
  tag !== "" && length(tag) <= MAX_TAG_LENGTH && !tag.includes(",");

/** Lo que llega de un archivo se recorta en lugar de rechazarse. */
const cut = (text: string, max: number) =>
  length(text) <= max ? text : [...text].slice(0, max).join("").trim();

export const importedName = (value: unknown): string | null =>
  typeof value === "string" ? cut(cleanName(value), MAX_NAME_LENGTH) || null : null;

export const importedNotes = (value: unknown): string | null =>
  typeof value === "string" ? cut(cleanNotes(value), MAX_NOTES_LENGTH) || null : null;

/** Las válidas, en su orden. El máximo por ruta se aplica al guardarlas. */
export const importedTags = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.flatMap((item) => {
        const tag = typeof item === "string" ? cleanTag(item) : "";
        return isTag(tag) ? [tag] : [];
      })
    : [];
