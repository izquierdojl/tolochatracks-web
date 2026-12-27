/**
 * Datos de entrada de los cálculos. Los instantes son microsegundos desde 1970,
 * como enteros: la app los usa y truncar antes de restar cambiaría duraciones.
 */
export interface TrackPoint {
  lat: number;
  lon: number;
  time: number;
  altitude: number | null;
  accuracy: number | null;
  speed: number | null;
  bearing: number | null;
  segment: number;
}

export const ACTIVITIES = ["correr", "caminar", "senderismo", "bicicleta", "otras"] as const;
export type Activity = (typeof ACTIVITIES)[number];

/** Velocidad máxima plausible de cada actividad, en m/s. */
export const MAX_SPEED: Record<Activity, number> = {
  correr: 30 / 3.6,
  caminar: 12 / 3.6,
  senderismo: 15 / 3.6,
  bicicleta: 80 / 3.6,
  otras: 120 / 3.6,
};

/** Como `Duration.inMilliseconds` de Dart, a partir de microsegundos. */
export const millis = (micros: number) => Math.trunc(micros / 1000);
