// Traducción de `AcumuladorRuta` y del resumen de `calcularEstadisticas`.
import { haversine, isAccurate, isPlausible, MovementDetector } from "./movement.ts";
import { type Activity, MAX_SPEED, millis, type TrackPoint } from "./types.ts";

const ELEVATION_THRESHOLD_METERS = 2;
const WARMUP = 5_000_000;
export const SPEED_WINDOW = 10_000_000;
export const WARMUP_MICROS = WARMUP;

export interface Totals {
  distance: number;
  elevationGain: number;
  elevationLoss: number;
  maxSpeed: number;
  minAltitude: number | null;
  maxAltitude: number | null;
  validPoints: number;
}

export function accumulate(points: TrackPoint[], activity: Activity): Totals {
  const maxPlausible = MAX_SPEED[activity];
  const movement = new MovementDetector();
  const totals: Totals = {
    distance: 0,
    elevationGain: 0,
    elevationLoss: 0,
    maxSpeed: 0,
    minAltitude: null,
    maxAltitude: null,
    validPoints: 0,
  };
  let previous: TrackPoint | null = null;
  let segmentStart = 0;
  let window: { time: number; distance: number }[] = [];
  let first = 0;
  let smoothed: number | null = null;
  let reference: number | null = null;

  for (const point of points) {
    if (!isAccurate(point)) continue;
    if (previous && point.segment !== previous.segment) previous = null;
    if (previous && !isPlausible(previous, point, maxPlausible)) continue;

    totals.validPoints += 1;
    const altitude = point.altitude;
    if (altitude !== null) {
      totals.minAltitude = Math.min(totals.minAltitude ?? altitude, altitude);
      totals.maxAltitude = Math.max(totals.maxAltitude ?? altitude, altitude);
      smoothed = smoothed === null ? altitude : smoothed + (altitude - smoothed) * 0.25;
      if (reference === null) {
        reference = smoothed;
      } else {
        const difference: number = smoothed - reference;
        if (difference >= ELEVATION_THRESHOLD_METERS) {
          totals.elevationGain += difference;
          reference = smoothed;
        } else if (difference <= -ELEVATION_THRESHOLD_METERS) {
          totals.elevationLoss += -difference;
          reference = smoothed;
        }
      }
    }

    if (!previous) {
      segmentStart = point.time;
      movement.startSegment(point);
      window = [{ time: point.time, distance: totals.distance }];
      first = 0;
    } else {
      const seconds = millis(point.time - previous.time) / 1000;
      const distance = haversine(previous, point);
      const valid = seconds > 0 && movement.add(point);
      if (valid) totals.distance += distance;
      window.push({ time: point.time, distance: totals.distance });
      while (window.length - first > 1 && point.time - window[first + 1]!.time >= SPEED_WINDOW) {
        first += 1;
      }
      if (valid && point.time - segmentStart >= WARMUP) {
        const derived = distance / seconds;
        let speed: number;
        if (point.speed !== null) {
          speed = Math.min(point.speed, derived);
        } else {
          const start = window[first]!;
          const windowSeconds = millis(point.time - start.time) / 1000;
          speed =
            windowSeconds >= (SPEED_WINDOW / 1_000_000) * 0.8
              ? (totals.distance - start.distance) / windowSeconds
              : derived;
        }
        totals.maxSpeed = Math.max(totals.maxSpeed, speed);
      }
    }
    previous = point;
  }
  return totals;
}

/** Los puntos que alimentan parciales y series. */
export function validPoints(points: TrackPoint[], activity: Activity): TrackPoint[] {
  const valid: TrackPoint[] = [];
  let previous: TrackPoint | null = null;
  for (const point of points) {
    if (previous && point.segment !== previous.segment) previous = null;
    if (!isAccurate(point)) continue;
    if (previous && !isPlausible(previous, point, MAX_SPEED[activity])) continue;
    valid.push(point);
    previous = point;
  }
  return valid;
}
