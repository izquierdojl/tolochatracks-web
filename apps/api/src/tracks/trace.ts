// El trazado de una ruta: un documento por columnas, porque los puntos siempre se
// leen juntos. Los decimales y los microsegundos se conservan exactos.
import type { TrackPoint } from "../calculations/types.ts";

interface Trace {
  lat: number[];
  lon: number[];
  t: number[];
  alt: (number | null)[];
  prec: (number | null)[];
  vel: (number | null)[];
  rumbo: (number | null)[];
  seg: number[];
  inicio: number;
  fin: number;
}

export interface TraceData {
  points: TrackPoint[];
  start: number;
  end: number;
}

export function encodeTrace({ points, start, end }: TraceData): Buffer {
  const trace: Trace = {
    lat: points.map((p) => p.lat),
    lon: points.map((p) => p.lon),
    t: points.map((p) => p.time),
    alt: points.map((p) => p.altitude),
    prec: points.map((p) => p.accuracy),
    vel: points.map((p) => p.speed),
    rumbo: points.map((p) => p.bearing),
    seg: points.map((p) => p.segment),
    inicio: start,
    fin: end,
  };
  return Buffer.from(JSON.stringify(trace));
}

export function decodeTrace(content: Buffer): TraceData {
  let trace: Trace;
  try {
    trace = JSON.parse(content.toString()) as Trace;
  } catch {
    // El error del intérprete llevaría coordenadas al registro.
    throw new Error("El trazado guardado está dañado");
  }
  return {
    start: trace.inicio,
    end: trace.fin,
    points: trace.t.map((time, i) => ({
      lat: trace.lat[i]!,
      lon: trace.lon[i]!,
      time,
      altitude: trace.alt[i]!,
      accuracy: trace.prec[i]!,
      speed: trace.vel[i]!,
      bearing: trace.rumbo[i]!,
      segment: trace.seg[i]!,
    })),
  };
}
