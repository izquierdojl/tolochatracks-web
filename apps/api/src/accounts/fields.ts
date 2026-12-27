import { z } from "zod";

export const DEFAULT_TIME_ZONE = "Europe/Madrid";
export const ROLES = ["persona", "administrador"] as const;
export const ROUTE_VIEWS = ["lista", "tarjetas", "calendario"] as const;
export const NAME_MAX = 80;
export const EMAIL_MAX = 254;

/** La lista del navegador puede diferir: la que vale es la de la API, con `UTC`. */
export const TIME_ZONES: readonly string[] = [...Intl.supportedValuesOf("timeZone"), "UTC"].sort();
const zones = new Set(TIME_ZONES);

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export const emailField = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email().max(EMAIL_MAX));

export const nameField = z
  .string()
  .trim()
  .min(1)
  // Caracteres, como los cuenta la base de datos, y no unidades UTF-16.
  .refine((name) => [...name].length <= NAME_MAX, `Debe tener como máximo ${NAME_MAX} caracteres`);

export const timeZoneField = z
  .string()
  .refine((zone) => zones.has(zone), "No es una zona horaria admitida");
