// Traducción de `calculos_ruta.dart` de la app: distancia, filtros y movimiento.
import { millis, type TrackPoint } from "./types.ts";

const EARTH_RADIUS_METERS = 6371000;
const MOVEMENT_WINDOW = 12_000_000;
const MIN_NET_METERS = 2.5;
const MIN_NET_RATIO = 0.6;
const MIN_MOVING_SPEED = 0.6;
export const MAX_ACCURACY_METERS = 40;
/** Hasta este tamaño, el recorrido de la ventana se suma punto a punto, como en la app. */
const DIRECT_SUM_LIMIT = 64;

export interface Position {
  lat: number;
  lon: number;
}

export function haversine(a: Position, b: Position): number {
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const deltaLat = ((b.lat - a.lat) * Math.PI) / 180;
  const deltaLon = ((b.lon - a.lon) * Math.PI) / 180;
  const h =
    Math.sin(deltaLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLon / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(Math.min(Math.max(h, 0), 1)));
}

export const isAccurate = (point: TrackPoint) =>
  point.accuracy === null || point.accuracy <= MAX_ACCURACY_METERS;

export function isPlausible(previous: TrackPoint, point: TrackPoint, maxSpeed: number): boolean {
  if (!isAccurate(point)) return false;
  const seconds = millis(point.time - previous.time) / 1000;
  if (seconds <= 0) return false;
  return haversine(previous, point) / seconds <= maxSpeed;
}

/**
 * Detecta si hay desplazamiento en los últimos 12 segundos. La ventana avanza
 * con un índice y, cuando es grande, su recorrido sale de sumas acumuladas:
 * recorrerla en cada punto sería cuadrático.
 */
export class MovementDetector {
  private points: TrackPoint[] = [];
  private travelled: number[] = [];
  private first = 0;

  startSegment(point: TrackPoint): void {
    this.points = [point];
    this.travelled = [0];
    this.first = 0;
  }

  add(point: TrackPoint): boolean {
    const last = this.points.length - 1;
    this.travelled.push(
      last < 0 ? 0 : this.travelled[last]! + haversine(this.points[last]!, point),
    );
    this.points.push(point);
    while (
      this.points.length - this.first > 2 &&
      point.time - this.points[this.first]!.time > MOVEMENT_WINDOW
    ) {
      this.first += 1;
    }

    const size = this.points.length - this.first;
    if (size < 2) return false;
    if (point.speed !== null && point.speed >= MIN_MOVING_SPEED) return true;
    const net = haversine(this.points[this.first]!, point);
    if (net < MIN_NET_METERS) return false;
    const total = this.windowLength(size);
    return total > 0 && net / total >= MIN_NET_RATIO;
  }

  private windowLength(size: number): number {
    const end = this.points.length - 1;
    if (size > DIRECT_SUM_LIMIT) return this.travelled[end]! - this.travelled[this.first]!;
    let total = 0;
    for (let i = this.first + 1; i <= end; i++) {
      total += haversine(this.points[i - 1]!, this.points[i]!);
    }
    return total;
  }
}
