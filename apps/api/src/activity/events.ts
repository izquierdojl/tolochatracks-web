// Tipos, sucesos y esquemas del registro de actividad.
import { z } from "zod";
import type { Activity } from "../calculations/types.ts";
import type { ActivityOrigin, ActivityType } from "../db/schema.ts";
import type { Actor } from "./client.ts";
import type { Change } from "./changes.ts";

export const ACTIVITY_TYPES = [
  "importacion",
  "ruta",
  "etiqueta",
  "accesorio",
  "acceso",
  "cuenta",
  "descarga",
] as const satisfies readonly ActivityType[];

export const ACTIVITY_ORIGINS = [
  "web",
  "app",
  "otro",
  "administracion",
  "sistema",
] as const satisfies readonly ActivityOrigin[];

export const changeValueSchema = z.union([z.string(), z.array(z.string()), z.null()]);

export const changeSchema = z.union([
  z.object({ campo: z.enum(["notas", "precio", "descripcion"]) }),
  z.object({ campo: z.string(), antes: changeValueSchema, despues: changeValueSchema }),
]);

export const noticeSchema = z.object({ codigo: z.string(), mensaje: z.string() });

export type NoticeData = z.infer<typeof noticeSchema>;

export interface ImportData {
  formato: "json" | "gpx" | null;
  motivo?: NoticeData;
}

export interface TagBatchData {
  anadidas: string[];
  quitadas: string[];
}

export interface TagChangeData {
  antes: string;
  despues?: string;
  rutas: number;
}

export interface RejectedAccessData {
  motivo: "CLAVE" | "DESACTIVADA" | "CADUCADA";
  espera?: true;
}

export interface AccountData {
  cambios: Change[];
}

export interface AccessoryData {
  modelo?: string;
  fecha?: string;
  cambios?: Change[];
  sustituidos?: string[];
  rutas?: number;
  anadidos?: string[];
  quitados?: string[];
  antes?: string;
  despues?: string;
  accesorios?: number;
}

export type ActivityData =
  | ImportData
  | TagBatchData
  | TagChangeData
  | AccessoryData
  | RejectedAccessData
  | AccountData;

export interface RouteRowData {
  cambios?: Change[];
  motivo?: NoticeData | null;
  avisos?: NoticeData[];
}

export interface RouteActivityRow {
  rutaId?: number | null;
  inicio?: Date | null;
  actividad?: Activity | null;
  resultado?: string | null;
  nombre?: string | null;
  datos?: RouteRowData | null;
}

export interface ActivityEvent {
  tipo: ActivityType;
  suceso: string;
  actor: Actor;
  error?: boolean;
  archivo?: string | null;
  datos?: ActivityData | null;
  rutas?: RouteActivityRow[];
}

/** Sucesos de importación. */
export const IMPORT_EVENTS = ["importar", "reemplazar", "restaurar"] as const;
export type ImportEvent = (typeof IMPORT_EVENTS)[number];
