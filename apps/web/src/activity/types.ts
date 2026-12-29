import type { Activity } from "../tracks/activities.ts";

export const ACTIVITY_TYPES = [
  "importacion",
  "ruta",
  "etiqueta",
  "accesorio",
  "acceso",
  "cuenta",
  "descarga",
] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export const ACTIVITY_ORIGINS = [
  "web",
  "app",
  "otro",
  "administracion",
  "sistema",
] as const;
export type ActivityOrigin = (typeof ACTIVITY_ORIGINS)[number];

export type ChangeValue = string | string[] | null;

export interface ActivityChange {
  campo: string;
  antes?: ChangeValue;
  despues?: ChangeValue;
}

export interface ActivityNotice {
  codigo: string;
  mensaje: string;
}

export interface ActivityRoute {
  id: number | null;
  visible: boolean;
  inicio: string | null;
  actividad: Activity | null;
  nombre: string | null;
  resultado: string | null;
  cambios: ActivityChange[];
  motivo: ActivityNotice | null;
  avisos: ActivityNotice[];
}

export interface ActivityEntry {
  id: number;
  fecha: string;
  tipo: ActivityType;
  suceso: string;
  origen: ActivityOrigin;
  error: boolean;
  archivo: string | null;
  ip: string | null;
  navegador: string | null;
  datos: unknown;
  numeroRutas: number;
  ruta: ActivityRoute | null;
}

export interface ActivityEntriesPage {
  entradas: ActivityEntry[];
  siguiente: string | null;
}

export interface ActivityRoutesPage {
  rutas: ActivityRoute[];
  siguiente: string | null;
}
