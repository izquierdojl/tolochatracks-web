// Traducción de las series de las gráficas, en metros, segundos y m/s.
import type { Step } from "./progress.ts";
import { SPEED_WINDOW, WARMUP_MICROS } from "./summary.ts";
import { millis } from "./types.ts";

export interface Sample {
  x: number;
  y: number;
  /** Posición, entre los puntos que cuentan, del que procede. */
  index: number;
}

export interface Series {
  /** Tiempo y distancia. */
  distance: Sample[];
  /** Distancia y velocidad. */
  speed: Sample[];
  /** Tiempo y velocidad. */
  speedByTime: Sample[];
  /** Distancia y altitud. */
  altitude: Sample[];
  /** Tiempo y altitud. */
  altitudeByTime: Sample[];
}

const MAX_SAMPLES = 240;

function sample(list: Sample[]): Sample[] {
  if (list.length <= MAX_SAMPLES) return list;
  const step = (list.length - 1) / (MAX_SAMPLES - 1);
  return Array.from(
    { length: MAX_SAMPLES },
    (_, i) => list[Math.min(Math.round(i * step), list.length - 1)]!,
  );
}

const seconds = (micros: number) => millis(micros) / 1000;

function speedSeries(steps: Step[]) {
  const byDistance: Sample[] = [];
  const byTime: Sample[] = [];
  let smoothed: number | null = null;
  let segmentStart = steps[0]!.time;
  // La ventana empieza donde lo diga el tramo o los 10 segundos; ambos avanzan.
  let runStart = 0;
  let timeStart = 0;
  for (let i = 1; i < steps.length; i++) {
    const previous = steps[i - 1]!;
    const current = steps[i]!;
    if (current.point.segment !== previous.point.segment) {
      segmentStart = current.time;
      runStart = i;
    }
    const distance = current.distance - previous.distance;
    const elapsed = seconds(current.time - previous.time);
    if (distance <= 0 || elapsed <= 0) continue;
    if (current.time - segmentStart < WARMUP_MICROS) continue;
    let speed: number;
    if (current.point.speed !== null) {
      speed = Math.min(current.point.speed, distance / elapsed);
    } else {
      while (timeStart < i && current.time - steps[timeStart]!.time > SPEED_WINDOW) timeStart++;
      const start = steps[Math.max(runStart, timeStart)]!;
      const windowSeconds = seconds(current.time - start.time);
      speed =
        windowSeconds >= (SPEED_WINDOW / 1_000_000) * 0.8
          ? (current.distance - start.distance) / windowSeconds
          : distance / elapsed;
    }
    smoothed = smoothed === null ? speed : smoothed + (speed - smoothed) * 0.35;
    byDistance.push({ x: current.distance, y: smoothed, index: i });
    byTime.push({ x: seconds(current.time), y: smoothed, index: i });
  }
  return { byDistance, byTime };
}

function altitudeSeries(steps: Step[]) {
  const byDistance: Sample[] = [];
  const byTime: Sample[] = [];
  let smoothed: number | null = null;
  for (const [index, step] of steps.entries()) {
    const altitude = step.point.altitude;
    if (altitude === null) continue;
    smoothed = smoothed === null ? altitude : smoothed + (altitude - smoothed) * 0.25;
    byDistance.push({ x: step.distance, y: smoothed, index });
    byTime.push({ x: seconds(step.time), y: smoothed, index });
  }
  return { byDistance, byTime };
}

export function series(steps: Step[]): Series {
  if (steps.length < 2) {
    return { distance: [], speed: [], speedByTime: [], altitude: [], altitudeByTime: [] };
  }
  // La muestra en 0 que añade la app es del primer punto.
  const distance: Sample[] = [{ x: 0, y: 0, index: 0 }];
  for (const [index, step] of steps.entries()) {
    distance.push({ x: seconds(step.time), y: step.distance, index });
  }
  const speed = speedSeries(steps);
  const altitude = altitudeSeries(steps);
  return {
    distance: sample(distance),
    speed: sample(speed.byDistance),
    speedByTime: sample(speed.byTime),
    altitude: sample(altitude.byDistance),
    altitudeByTime: sample(altitude.byTime),
  };
}
