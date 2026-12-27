// La forma del recorrido en posiciones relativas, sin coordenadas geográficas.
import type { Position } from "../calculations/movement.ts";

const SAMPLES = 200;
const SIZE = 1000;

/**
 * `[x0, y0, x1, y1, ...]` de 0 a 1000, con como máximo 201 puntos. Conserva las
 * proporciones y centra el recorrido. Nula si no hay forma que dibujar.
 */
export function thumbnail(points: Position[]): number[] | null {
  if (points.length < 2) return null;
  const step = Math.ceil(points.length / SAMPLES);
  const sample: Position[] = [];
  for (let i = 0; i < points.length; i += step) sample.push(points[i]!);
  const last = points[points.length - 1]!;
  if (sample[sample.length - 1] !== last) sample.push(last);

  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;
  for (const { lat, lon } of sample) {
    minLat = Math.min(minLat, lat);
    maxLat = Math.max(maxLat, lat);
    minLon = Math.min(minLon, lon);
    maxLon = Math.max(maxLon, lon);
  }
  // Un grado de longitud mide menos cuanto más lejos del ecuador.
  const factor = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
  const width = (maxLon - minLon) * factor;
  const height = maxLat - minLat;
  const range = Math.max(width, height);
  if (!(range > 0)) return null;

  const scale = SIZE / range;
  const left = (SIZE - width * scale) / 2;
  const top = (SIZE - height * scale) / 2;
  return sample.flatMap(({ lat, lon }) => [
    Math.round(left + (lon - minLon) * factor * scale),
    Math.round(top + (maxLat - lat) * scale),
  ]);
}
