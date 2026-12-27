// Traducción de los parciales y de la distancia por minuto.
import type { Step } from "./progress.ts";
import { millis } from "./types.ts";

export const DISTANCE_STEPS = [100, 200, 500, 1000, 5000, 10000];
export const TIME_STEPS = [60, 300, 600, 900, 1200, 1800, 2700, 3600];

export type SplitMode = "distancia" | "tiempo";

/** `step` en metros o en segundos, según el modo. */
export interface SplitConfig {
  mode: SplitMode;
  step: number;
}

export interface Split {
  number: number;
  distance: number;
  /** Microsegundos. */
  duration: number;
  speed: number;
  altitude: number | null;
  complete: boolean;
  highlight: "masRapido" | "masLento" | null;
}

const CUT_EPSILON_METERS = 0.1;
const MIN_PARTIAL_METERS = 20;
/** Microsegundos. */
const MIN_PARTIAL_TIME = 10_000_000;
/** Más no caben en una respuesta razonable, sea cual sea el archivo. */
export const MAX_SPLITS = 5000;
export const MAX_MINUTES = 5000;

interface Section {
  number: number;
  fromDistance: number;
  toDistance: number;
  fromTime: number;
  toTime: number;
  complete: boolean;
}

/** `clamp(0, 1)` de Dart, que lleva a 1 el resultado de dividir 0 entre 0. */
const unit = (value: number) => (value < 0 ? 0 : value <= 1 ? value : 1);

const tooShort = (total: Step, mode: SplitMode) =>
  mode === "distancia" ? total.distance < MIN_PARTIAL_METERS : total.time < MIN_PARTIAL_TIME;

/** Cuántos parciales saldrían, sin generarlos. */
export function countSplits(steps: Step[], { mode, step }: SplitConfig): number {
  if (steps.length < 2) return 0;
  const total = steps[steps.length - 1]!;
  if (tooShort(total, mode)) return 0;
  if (mode === "distancia") {
    const complete = Math.floor((total.distance + CUT_EPSILON_METERS) / step);
    return complete + (total.distance - complete * step > MIN_PARTIAL_METERS ? 1 : 0);
  }
  const complete = Math.floor(millis(total.time) / (step * 1000));
  return complete + (total.time - complete * step * 1_000_000 >= MIN_PARTIAL_TIME ? 1 : 0);
}

/** Si el paso excede el límite, y el menor del mismo modo que cabe. */
export function splitLimit(steps: Step[], config: SplitConfig) {
  const fits = (step: number) => countSplits(steps, { ...config, step }) <= MAX_SPLITS;
  if (fits(config.step)) return { omitted: false, suggestedStep: null };
  const options = config.mode === "distancia" ? DISTANCE_STEPS : TIME_STEPS;
  const suggestedStep = options.find((step) => step > config.step && fits(step)) ?? null;
  return { omitted: true, suggestedStep };
}

/** Si la actividad abarca demasiados minutos para darlos uno a uno. */
export const tooManyMinutes = (steps: Step[]) =>
  (steps[steps.length - 1]?.time ?? 0) > MAX_MINUTES * 60_000_000;

export function splits(steps: Step[], config: SplitConfig): Split[] {
  if (steps.length < 2) return [];
  const total = steps[steps.length - 1]!;
  const byDistance = config.mode === "distancia";
  if (tooShort(total, config.mode)) return [];

  const sections = byDistance
    ? byDistanceSections(steps, config.step)
    : byTimeSections(steps, config.step);
  if (!sections.length) return [];

  const sums = new Array<number>(sections.length).fill(0);
  const counts = new Array<number>(sections.length).fill(0);
  let index = 0;
  for (const step of steps) {
    const value = byDistance ? step.distance : millis(step.time) / 1000;
    while (index < sections.length - 1) {
      const section = sections[index]!;
      if (value < (byDistance ? section.toDistance : millis(section.toTime) / 1000)) break;
      index += 1;
    }
    const altitude = step.point.altitude;
    if (altitude !== null) {
      sums[index]! += altitude;
      counts[index]! += 1;
    }
  }

  return highlighted(
    sections.map((section, i) => {
      const distance = section.toDistance - section.fromDistance;
      const duration = section.toTime - section.fromTime;
      const seconds = millis(duration) / 1000;
      return {
        number: section.number,
        distance: Math.max(distance, 0),
        duration: Math.max(duration, 0),
        speed: seconds > 0 && distance > 0 ? distance / seconds : 0,
        altitude: counts[i]! > 0 ? sums[i]! / counts[i]! : null,
        complete: section.complete,
        highlight: null,
      };
    }),
  );
}

function byDistanceSections(steps: Step[], size: number): Section[] {
  const sections: Section[] = [];
  let number = 1;
  let fromDistance = 0;
  let fromTime = 0;
  for (let i = 1; i < steps.length; i++) {
    const previous = steps[i - 1]!;
    const current = steps[i]!;
    if (current.distance <= previous.distance) continue;
    while (current.distance >= number * size - CUT_EPSILON_METERS) {
      const limit = number * size;
      const fraction = unit(
        (limit - previous.distance) / (current.distance - previous.distance),
      );
      const from = millis(previous.time);
      const time = Math.round(from + (millis(current.time) - from) * fraction) * 1000;
      sections.push({
        number,
        fromDistance,
        toDistance: limit,
        fromTime,
        toTime: time,
        complete: true,
      });
      number += 1;
      fromDistance = limit;
      fromTime = time;
    }
  }
  const last = steps[steps.length - 1]!;
  if (last.distance - fromDistance > MIN_PARTIAL_METERS) {
    sections.push({
      number,
      fromDistance,
      toDistance: last.distance,
      fromTime,
      toTime: last.time,
      complete: false,
    });
  }
  return sections;
}

function byTimeSections(steps: Step[], size: number): Section[] {
  const sections: Section[] = [];
  let number = 1;
  let fromDistance = 0;
  let fromTime = 0;
  for (let i = 1; i < steps.length; i++) {
    const previous = steps[i - 1]!;
    const current = steps[i]!;
    const delta = current.time - previous.time;
    if (delta <= 0) continue;
    while (millis(current.time) >= number * size * 1000) {
      const limit = number * size * 1000;
      const fraction = unit((limit - millis(previous.time)) / millis(delta));
      const distance = previous.distance + (current.distance - previous.distance) * fraction;
      sections.push({
        number,
        fromDistance,
        toDistance: distance,
        fromTime,
        toTime: limit * 1000,
        complete: true,
      });
      number += 1;
      fromDistance = distance;
      fromTime = limit * 1000;
    }
  }
  const last = steps[steps.length - 1]!;
  if (last.time - fromTime >= MIN_PARTIAL_TIME) {
    sections.push({
      number,
      fromDistance,
      toDistance: last.distance,
      fromTime,
      toTime: last.time,
      complete: false,
    });
  }
  return sections;
}

/** Marca el parcial completo más rápido y el más lento, si hay al menos tres. */
function highlighted(list: Split[]): Split[] {
  let count = 0;
  let max = 0;
  let min = Infinity;
  for (const split of list) {
    if (!split.complete) continue;
    count += 1;
    max = Math.max(max, split.speed);
    min = Math.min(min, split.speed);
  }
  if (count < 3 || max <= 0 || max - min < 1e-6) return list;
  for (const split of list) {
    if (!split.complete) continue;
    if (Math.abs(split.speed - max) < 1e-6) split.highlight = "masRapido";
    else if (Math.abs(split.speed - min) < 1e-6) split.highlight = "masLento";
  }
  return list;
}

/** Metros recorridos en cada minuto de actividad; la posición es el minuto. */
export function metersPerMinute(steps: Step[]): number[] {
  const meters: number[] = [];
  for (let i = 1; i < steps.length; i++) {
    const distance = steps[i]!.distance - steps[i - 1]!.distance;
    const from = millis(steps[i - 1]!.time) / 1000;
    const to = millis(steps[i]!.time) / 1000;
    if (distance <= 0 || to <= from) continue;
    for (let minute = Math.floor(from / 60); minute <= Math.floor(to / 60); minute++) {
      const overlap = Math.min(to, (minute + 1) * 60) - Math.max(from, minute * 60);
      if (overlap <= 0) continue;
      while (meters.length <= minute) meters.push(0);
      meters[minute]! += distance * (overlap / (to - from));
    }
  }
  return meters;
}
