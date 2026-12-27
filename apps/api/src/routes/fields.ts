// Los datos de entrada que comparten las operaciones de rutas, etiquetas y papelera.
import { z } from "zod";
import { ACTIVITIES } from "../calculations/types.ts";
import {
  cleanName,
  cleanNotes,
  cleanTag,
  isTag,
  length,
  MAX_NAME_LENGTH,
  MAX_NOTES_LENGTH,
  MAX_ROUTE_TAGS,
  MAX_TAG_LENGTH,
} from "../tags/names.ts";
import { decodeCursor } from "../tracks/list.ts";

export const MAX_BATCH = 100;

export const id = z.number().int().min(1).max(4_294_967_295);
export const textId = z.coerce.number().int().min(1).max(4_294_967_295);
export const routeParams = z.object({ id: textId });

const unique = <T>(list: T[]) => [...new Set(list)];

/** Un lote de rutas propias; las repetidas cuentan una vez. */
export const routeIds = z.array(id).min(1).max(MAX_BATCH).transform(unique);
export const tagIds = z.array(id).transform(unique);

/** Se normaliza antes de medirlo. Vacío: se quita. */
const text = (clean: (value: string) => string, max: number) =>
  z
    .string()
    .refine((value) => length(clean(value)) <= max, `Debe tener como máximo ${max} caracteres`)
    .transform(clean);

export const routeName = text(cleanName, MAX_NAME_LENGTH);
export const routeNotes = text(cleanNotes, MAX_NOTES_LENGTH);

export const tagName = z
  .string()
  .refine(
    (value) => isTag(cleanTag(value)),
    `Debe tener de 1 a ${MAX_TAG_LENGTH} caracteres y ninguna coma`,
  )
  .transform(cleanTag);

export const activity = z.enum(ACTIVITIES).optional();

/** `etiqueta`, una o repetida. */
export const tagFilter = z
  .union([textId, z.array(textId).max(MAX_ROUTE_TAGS)])
  .transform((value) => [value].flat())
  .optional();

export const tagView = z.object({ id: z.number().int(), nombre: z.string() });

export const cursor = z
  .string()
  .refine((value) => decodeCursor(value) !== undefined, "La referencia de página no es válida")
  .optional();
