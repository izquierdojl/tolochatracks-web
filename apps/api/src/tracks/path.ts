// El recorrido simplificado para dibujarlo, separado por tramos.
import { haversine } from "../calculations/movement.ts";
import type { TrackPoint } from "../calculations/types.ts";

export const MAX_PATH_POINTS = 20_000;
const MIN_METERS = 2;

export type Coordinates = [lat: number, lon: number];

export interface Path {
  tramos: Coordinates[][];
  /** El primer y el último punto que cuentan. */
  inicio: Coordinates | null;
  fin: Coordinates | null;
}

/** 6 decimales: unos 10 cm. */
const round = (value: number) => Math.round(value * 1e6) / 1e6;
const coordinates = ({ lat, lon }: TrackPoint): Coordinates => [round(lat), round(lon)];

function segments(points: TrackPoint[]): TrackPoint[][] {
  const list: TrackPoint[][] = [];
  points.forEach((point, i) => {
    if (i === 0 || point.segment !== points[i - 1]!.segment) list.push([point]);
    else list[list.length - 1]!.push(point);
  });
  return list;
}

/** El primero, el último y los que se alejan más de `meters` del último conservado. */
function thin(segment: TrackPoint[], meters: number): TrackPoint[] {
  const kept = [segment[0]!];
  for (let i = 1; i < segment.length - 1; i++) {
    if (haversine(kept[kept.length - 1]!, segment[i]!) > meters) kept.push(segment[i]!);
  }
  if (segment.length > 1) kept.push(segment[segment.length - 1]!);
  return kept;
}

const fitsIn = (kept: TrackPoint[], meters: number) =>
  kept.length === 1 || (kept.length === 2 && haversine(kept[0]!, kept[1]!) <= meters);

/** `points` son los que cuentan en las cifras. */
export function simplifiedPath(points: TrackPoint[]): Path {
  const list = segments(points);
  let tramos: TrackPoint[][];
  // Cada vuelta es lineal. Al doblar la distancia acaba cabiendo, también si
  // cada punto forma un tramo, porque desde la segunda se omiten los pequeños.
  for (let meters = MIN_METERS; ; meters *= 2) {
    const first = meters === MIN_METERS;
    let total = 0;
    tramos = [];
    for (const segment of list) {
      const kept = thin(segment, meters);
      if (!first && fitsIn(kept, meters)) continue;
      tramos.push(kept);
      total += kept.length;
    }
    if (total <= MAX_PATH_POINTS) break;
  }
  const first = points[0];
  const last = points[points.length - 1];
  return {
    tramos: tramos.map((tramo) => tramo.map(coordinates)),
    inicio: first ? coordinates(first) : null,
    fin: last ? coordinates(last) : null,
  };
}
