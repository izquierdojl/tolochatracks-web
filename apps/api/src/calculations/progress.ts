// Distancia, tiempo activo y tiempo en movimiento acumulados punto a punto.
import { haversine, MovementDetector } from "./movement.ts";
import type { TrackPoint } from "./types.ts";

export interface Step {
  point: TrackPoint;
  distance: number;
  time: number;
  moving: number;
}

export function progress(points: TrackPoint[], start: number | null): Step[] {
  const [head] = points;
  if (!head) return [];
  let time = Math.max(head.time - (start ?? head.time), 0);
  const steps: Step[] = [{ point: head, distance: 0, time, moving: 0 }];
  let previous = head;
  let distance = 0;
  let moving = 0;
  const movement = new MovementDetector();
  movement.startSegment(head);
  for (let i = 1; i < points.length; i++) {
    const point = points[i]!;
    const delta = point.time - previous.time;
    const newSegment = point.segment !== previous.segment;
    if (!newSegment && delta >= 0) time += delta;
    const length = newSegment ? 0 : haversine(previous, point);
    if (newSegment) {
      movement.startSegment(point);
    } else if (delta > 0 && movement.add(point)) {
      distance += length;
      if (length > 0) moving += delta;
    }
    steps.push({ point, distance, time, moving });
    previous = point;
  }
  return steps;
}
