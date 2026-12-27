// Las columnas que dependen de la actividad, comunes a importar y a corregirla.
import { CALCULATION_VERSION, type RouteData, summarize, type Summary } from "../calculations/statistics.ts";
import { validPoints } from "../calculations/summary.ts";
import type { Activity } from "../calculations/types.ts";
import { thumbnail } from "./thumbnail.ts";

export interface Derived {
  summary: Summary;
  thumbnail: string | null;
}

export function derive(route: RouteData): Derived {
  const shape = thumbnail(validPoints(route.points, route.activity));
  return { summary: summarize(route), thumbnail: shape && JSON.stringify(shape) };
}

export const activityColumns = (activity: Activity, { summary, thumbnail }: Derived) => ({
  actividad: activity,
  distancia: summary.distance,
  velocidad_media: summary.averageSpeed,
  velocidad_maxima: summary.maxSpeed,
  desnivel_positivo: summary.elevationGain,
  desnivel_negativo: summary.elevationLoss,
  velocidad_media_total: summary.overallSpeed,
  velocidad_media_movimiento: summary.movingSpeed,
  altitud_minima: summary.minAltitude,
  altitud_maxima: summary.maxAltitude,
  puntos_validos: summary.validPoints,
  calculo_version: CALCULATION_VERSION,
  miniatura: thumbnail,
});
