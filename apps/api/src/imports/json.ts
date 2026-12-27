// Mismas reglas que `Sesion.desdeJson` y `PuntoRuta.desdeJson` de la app.
import { ACTIVITIES, type Activity, type TrackPoint } from "../calculations/types.ts";
import { importedName, importedNotes, importedTags } from "../tags/names.ts";
import { unreadableFile, unsupportedFile } from "./errors.ts";
import type { ParsedFile, ParsedRoute } from "./model.ts";
import { parseInstant } from "./time.ts";
import { checkPoints, rejection } from "./validate.ts";
import { parseAltitude, parseCoordinates, parseNumber } from "./values.ts";

const CURRENT_FORMAT = 3;
const MAX_ID_LENGTH = 100;
const GAP = 60_000_000;
const INTEGER = /^\s*[+-]?\d+\s*$/;

type JsonObject = Record<string, unknown>;

const isObject = (value: unknown): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function parseSegment(value: unknown): number {
  const number =
    typeof value === "number" ? value : INTEGER.test(String(value)) ? Number(value) : 0;
  const integer = Math.trunc(number);
  return Number.isSafeInteger(integer) && integer > 0 ? integer : 0;
}

function parseId(value: unknown): string | null {
  if (!["string", "number", "boolean"].includes(typeof value)) return null;
  const id = String(value);
  return id && [...id].length <= MAX_ID_LENGTH ? id : null;
}

function parsePoint(element: unknown): { point: TrackPoint | null; hasTime: boolean } {
  if (!isObject(element)) return { point: null, hasTime: false };
  const time = parseInstant(element.t);
  const position = parseCoordinates(element.lat, element.lon);
  if (!position || time === null) return { point: null, hasTime: time !== null };
  return {
    hasTime: true,
    point: {
      ...position,
      time,
      altitude: parseAltitude(element.alt),
      accuracy: parseNumber(element.prec),
      speed: parseNumber(element.vel),
      bearing: parseNumber(element.rumbo),
      segment: parseSegment(element.seg),
    },
  };
}

function parseRoute(data: JsonObject): ParsedRoute {
  const format = typeof data.formato === "number" ? Math.trunc(data.formato) : 2;
  const list = Array.isArray(data.puntos) ? data.puntos : null;
  const rejected = (discarded: number, notice: ParsedRoute["rejection"] & object): ParsedRoute => ({
    name: null,
    discarded,
    rejection: notice,
  });
  if (format > CURRENT_FORMAT) return rejected(0, rejection("NEWER_FORMAT"));
  if (!list) throw unsupportedFile();

  const appId = parseId(data.id);
  const start = parseInstant(data.inicio);
  if (appId === null || start === null) {
    const missing = [
      ...(appId === null ? ["un identificador válido"] : []),
      ...(start === null ? ["una hora de inicio válida"] : []),
    ].join(" ni ");
    return rejected(0, rejection("INVALID_ROUTE", `La ruta no tiene ${missing}`));
  }
  const end = parseInstant(data.fin);
  if (end === null) return rejected(0, rejection("UNFINISHED_ROUTE"));

  const points: TrackPoint[] = [];
  let withTime = 0;
  for (const element of list) {
    const { point, hasTime } = parsePoint(element);
    if (hasTime) withTime += 1;
    if (point) points.push(point);
  }
  const discarded = list.length - points.length;
  points.sort((a, b) => a.time - b.time);
  if (format < CURRENT_FORMAT) {
    let segment = 0;
    points.forEach((point, i) => {
      if (i > 0 && point.time - points[i - 1]!.time > GAP) segment += 1;
      point.segment = segment;
    });
  }

  const seconds = typeof data.duracionSegundos === "number" ? data.duracionSegundos : 0;
  const activeTime = seconds > 0 ? Math.trunc(seconds) * 1_000_000 : 0;
  const notice = checkPoints(
    list.length,
    withTime,
    points.map((point) => point.time),
    [start, end],
    activeTime,
  );
  if (notice) return rejected(discarded, notice);

  const activity = ACTIVITIES.includes(data.actividad as Activity)
    ? (data.actividad as Activity)
    : "otras";
  const name = importedName(data.nombre);
  const notes = importedNotes(data.notas);
  const tags = importedTags(data.etiquetas);
  return {
    name,
    discarded,
    route: { appId, name, notes, tags, activity, start, end, activeTime, points },
  };
}

export function parseJson(text: string): ParsedFile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    // El error del intérprete incluye un fragmento del archivo: se descarta entero.
    throw unreadableFile();
  }
  if (!isObject(data)) throw unsupportedFile();
  return { origin: "json", routes: [parseRoute(data)] };
}
