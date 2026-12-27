// Archivos ficticios generados en código: rectas hacia el norte sin relación con
// ningún recorrido real.
export const METERS_PER_DEGREE = 111_194.92664455874;
export const BASE = Date.parse("2026-05-01T08:00:00.000Z");

export interface FakePoint {
  /** Segundos desde `BASE`. */
  at: number;
  /** Metros al norte del origen. */
  north: number;
  alt?: number;
  prec?: number;
  seg?: number;
}

export const lat = (north: number) => Number((41 + north / METERS_PER_DEGREE).toFixed(7));
export const LON = -0.3;
export const instant = (seconds: number) =>
  new Date(BASE + Math.round(seconds * 1000)).toISOString();

/** `count` puntos cada `every` segundos, a `speed` m/s. */
export const line = (count = 61, speed = 2, every = 1, from = 0): FakePoint[] =>
  Array.from({ length: count }, (_, i) => ({
    at: from + i * every,
    north: i * every * speed,
    alt: 500 + i / 10,
  }));

export function jsonRoute(points = line(), overrides: Record<string, unknown> = {}) {
  return {
    formato: 3,
    id: "ficticia-1",
    actividad: "correr",
    inicio: instant(points[0]?.at ?? 0),
    fin: instant(points.at(-1)?.at ?? 0),
    duracionSegundos: Math.round((points.at(-1)?.at ?? 0) - (points[0]?.at ?? 0)),
    exportada: false,
    puntos: points.map(({ at, north, ...rest }) => ({
      lat: lat(north),
      lon: LON,
      t: instant(at),
      ...rest,
    })),
    ...overrides,
  };
}

export const jsonFile = (points?: FakePoint[], overrides?: Record<string, unknown>) =>
  Buffer.from(JSON.stringify(jsonRoute(points, overrides)));

export interface FakeTrack {
  name?: string;
  type?: string;
  /** Un `trkseg` por lista. */
  segments: FakePoint[][];
  timeless?: boolean;
}

export function trackXml({ name, type, segments, timeless }: FakeTrack): string {
  const point = ({ at, north, alt }: FakePoint) =>
    `<trkpt lat="${lat(north)}" lon="${LON}">` +
    (alt === undefined ? "" : `<ele>${alt}</ele>`) +
    (timeless ? "" : `<time>${instant(at)}</time>`) +
    "</trkpt>";
  return (
    "<trk>" +
    (name === undefined ? "" : `<name>${name}</name>`) +
    (type === undefined ? "" : `<type>${type}</type>`) +
    segments.map((list) => `<trkseg>${list.map(point).join("")}</trkseg>`).join("") +
    "</trk>"
  );
}

export function gpx(
  tracks: FakeTrack[] = [{ type: "running", segments: [line()] }],
  { creator = "Ficticio", version = "1.1" } = {},
): string {
  return (
    '<?xml version="1.0" encoding="UTF-8"?>' +
    `<gpx version="${version}" creator="${creator}" ` +
    `xmlns="http://www.topografix.com/GPX/${version.replace(".", "/")}">` +
    tracks.map(trackXml).join("") +
    "</gpx>"
  );
}

export const gpxFile = (...args: Parameters<typeof gpx>) => Buffer.from(gpx(...args));
