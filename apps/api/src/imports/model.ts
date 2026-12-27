import type { Activity, TrackPoint } from "../calculations/types.ts";

export type Origin = "json" | "gpx";

export type RejectionCode =
  | "NEWER_FORMAT"
  | "INVALID_ROUTE"
  | "UNFINISHED_ROUTE"
  | "NO_TIMES"
  | "TOO_FEW_POINTS"
  | "TOO_LONG";

export interface Notice {
  codigo: string;
  mensaje: string;
}

/** Ruta leída de un archivo y apta para guardarse. Los instantes, en microsegundos. */
export interface ImportedRoute {
  appId: string | null;
  name: string | null;
  /** Solo las trae un JSON descargado de la web. */
  notes: string | null;
  tags: string[];
  activity: Activity;
  start: number;
  end: number;
  activeTime: number;
  /** Con hora y coordenadas válidas, ordenados por hora y sin filtros de calidad. */
  points: TrackPoint[];
}

export type ParsedRoute =
  | { name: string | null; discarded: number; route: ImportedRoute; rejection?: undefined }
  | { name: string | null; discarded: number; route?: undefined; rejection: Notice };

export interface ParsedFile {
  origin: Origin;
  routes: ParsedRoute[];
}
