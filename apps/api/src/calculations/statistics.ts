// `calcularEstadisticas` de la app 0.13.3. Funciones puras, sin base de datos ni HTTP.
import { progress, type Step } from "./progress.ts";
import { type Series, series } from "./series.ts";
import {
  metersPerMinute,
  type Split,
  type SplitConfig,
  splitLimit,
  splits,
  tooManyMinutes,
} from "./splits.ts";
import { accumulate, type Totals, validPoints } from "./summary.ts";
import { type Activity, millis, type TrackPoint } from "./types.ts";

/** Sube cuando cambie alguna fórmula: se guarda con cada ruta. */
export const CALCULATION_VERSION = 1;

export interface RouteData {
  points: TrackPoint[];
  activity: Activity;
  /** Microsegundos. */
  activeTime: number;
  start: number | null;
  end: number | null;
}

export interface Summary extends Totals {
  activeTimeMs: number;
  totalTimeMs: number;
  averageSpeed: number;
  overallSpeed: number | null;
  movingSpeed: number | null;
  /** Segundos por kilómetro. */
  pace: number | null;
}

export interface Statistics {
  summary: Summary;
  splits: Split[];
  splitsOmitted: boolean;
  /** En metros o segundos, si se han omitido y alguno cabe. */
  suggestedStep: number | null;
  metersPerMinute: number[];
  minutesOmitted: boolean;
  series: Series;
  /** Los puntos que cuentan: el `index` de cada muestra apunta a ellos. */
  points: TrackPoint[];
}

const average = (meters: number, micros: number) =>
  meters <= 0 || micros <= 0 ? null : meters / (millis(micros) / 1000);

function pace(distance: number, activeMs: number): number | null {
  if (distance < 5 || activeMs <= 0) return null;
  const perKm = activeMs / 1000 / (distance / 1000);
  if (perKm <= 0 || perKm > 359999) return null;
  return Math.round(perKm * 1000) / 1000;
}

function summaryAndSteps(data: RouteData): { summary: Summary; steps: Step[] } {
  const { points, activity, activeTime } = data;
  const totals = accumulate(points, activity);
  const first = points[0];
  const last = points[points.length - 1];
  const start = data.start ?? first?.time ?? null;
  let totalTime = 0;
  if (data.end !== null && start !== null) totalTime = data.end - start;
  else if (points.length >= 2) totalTime = last!.time - first!.time;
  totalTime = Math.max(totalTime, 0);

  const steps = progress(validPoints(points, activity), start);
  const moving = Math.min(steps[steps.length - 1]?.moving ?? 0, activeTime);
  const activeTimeMs = millis(activeTime);
  return {
    steps,
    summary: {
      ...totals,
      activeTimeMs,
      totalTimeMs: millis(totalTime),
      averageSpeed: activeTimeMs > 0 ? totals.distance / (activeTimeMs / 1000) : 0,
      overallSpeed: average(totals.distance, totalTime),
      movingSpeed: average(totals.distance, moving),
      pace: pace(totals.distance, activeTimeMs),
    },
  };
}

export const summarize = (data: RouteData): Summary => summaryAndSteps(data).summary;

export function calculate(data: RouteData, config: SplitConfig): Statistics {
  const { summary, steps } = summaryAndSteps(data);
  const limit = splitLimit(steps, config);
  const minutesOmitted = tooManyMinutes(steps);
  return {
    summary,
    splits: limit.omitted ? [] : splits(steps, config),
    splitsOmitted: limit.omitted,
    suggestedStep: limit.suggestedStep,
    metersPerMinute: minutesOmitted ? [] : metersPerMinute(steps),
    minutesOmitted,
    series: series(steps),
    points: steps.map((step) => step.point),
  };
}
