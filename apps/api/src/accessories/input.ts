// Esquemas de entrada de las operaciones de accesorios.
import { z } from "zod";
import { ACTIVITIES } from "../calculations/types.ts";
import {
  cleanDescription,
  cleanModel,
  cleanType,
  isDay,
  isDescription,
  isModel,
  isType,
  MAX_DESCRIPTION_LENGTH,
  MAX_MODEL_LENGTH,
  MAX_PRICE_CENTIMOS,
  MAX_TYPE_LENGTH,
} from "./names.ts";

const unique = <T>(list: T[]) => [...new Set(list)];

export const dayField = z.iso
  .date({ abort: true })
  .refine(isDay, "Debe ser una fecha válida con el formato AAAA-MM-DD");

export const modelField = z
  .string()
  .refine(isModel, `Debe tener de 1 a ${MAX_MODEL_LENGTH} caracteres`)
  .transform(cleanModel);

export const descriptionField = z
  .union([
    z
      .string()
      .refine(
        isDescription,
        `Debe tener como máximo ${MAX_DESCRIPTION_LENGTH} caracteres`,
      )
      .transform((value) => cleanDescription(value) || null),
    z.null(),
  ]);

const typeText = z
  .string()
  .refine(
    (value) => cleanType(value) === "" || isType(value),
    `Debe tener como máximo ${MAX_TYPE_LENGTH} caracteres`,
  )
  .transform((value) => cleanType(value) || null);

export const typeField = z.union([typeText, z.null()]);

export const typeNameField = z
  .string()
  .refine(isType, `Debe tener de 1 a ${MAX_TYPE_LENGTH} caracteres`)
  .transform(cleanType);

export const priceField = z
  .number()
  .int("Debe ser un número entero de céntimos")
  .min(0, "El precio no puede ser negativo")
  .max(MAX_PRICE_CENTIMOS, "El precio no puede pasar de 100.000 €");

export const activitiesField = z
  .array(z.enum(ACTIVITIES))
  .transform(unique);

export const createAccessoryBody = z.strictObject({
  modelo: modelField,
  precioCentimos: priceField,
  adquirido: dayField,
  descripcion: descriptionField.optional(),
  tipo: typeField.optional(),
  actividades: activitiesField.optional(),
  sustituir: z.boolean().optional(),
});

export const editAccessoryBody = z
  .strictObject({
    modelo: modelField.optional(),
    precioCentimos: priceField.optional(),
    adquirido: dayField.optional(),
    descripcion: descriptionField.optional(),
    tipo: typeField.optional(),
    actividades: activitiesField.optional(),
    sustituir: z.boolean().optional(),
  })
  .refine(
    (body) =>
      body.modelo !== undefined ||
      body.precioCentimos !== undefined ||
      body.adquirido !== undefined ||
      body.descripcion !== undefined ||
      body.tipo !== undefined ||
      body.actividades !== undefined,
    { message: "No hay nada que cambiar" },
  );

export const retirementBody = z.strictObject({ fecha: dayField });

export const renameTypeBody = z.object({
  nombre: typeNameField,
  unir: z.boolean().optional(),
});

/** `actividad`, una o repetida. */
export const activityFilter = z
  .union([z.enum(ACTIVITIES), z.array(z.enum(ACTIVITIES)).min(1).max(ACTIVITIES.length)])
  .transform((value) => unique([value].flat()));

export const previousRoutesQuery = z.object({
  desde: dayField,
  actividad: activityFilter,
});

export const previousRoutesBody = z.strictObject({
  desde: dayField,
  actividades: activitiesField.refine(
    (list) => list.length > 0,
    "Indica al menos una actividad",
  ),
});
