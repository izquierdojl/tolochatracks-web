// Lectura de los tracks de un GPX 1.0 o 1.1. `saxes` no resuelve las entidades que
// declare el archivo ni lee nada externo.
import { SaxesParser } from "saxes";
import type { Activity, TrackPoint } from "../calculations/types.ts";
import { importedName } from "../tags/names.ts";
import { noTracks, unreadableFile, unsupportedFile } from "./errors.ts";
import type { ParsedFile, ParsedRoute } from "./model.ts";
import { parseInstant } from "./time.ts";
import { checkPoints } from "./validate.ts";
import { parseAltitude, parseCoordinates } from "./values.ts";

/** Un GPX real no pasa de unos pocos niveles; más haría cuadrática la lectura. */
const MAX_DEPTH = 100;
const GAP = 60_000_000;
const APP_CREATOR = "TolochaTracks";

const TYPES: Record<Exclude<Activity, "otras">, string[]> = {
  correr: [
    "running",
    "run",
    "correr",
    "trail_running",
    "street_running",
    "track_running",
    "treadmill_running",
  ],
  caminar: ["walking", "walk", "caminar", "casual_walking", "speed_walking"],
  senderismo: ["hiking", "hike", "senderismo"],
  bicicleta: [
    "cycling",
    "biking",
    "ride",
    "bicicleta",
    "road_biking",
    "mountain_biking",
    "gravel_cycling",
  ],
};
const ACTIVITY_BY_TYPE = new Map(
  Object.entries(TYPES).flatMap(([activity, types]) =>
    types.map((type) => [type, activity as Activity]),
  ),
);

export const activityFromType = (type: string): Activity =>
  ACTIVITY_BY_TYPE.get(type.trim().toLowerCase().replace(/[- ]/g, "_")) ?? "otras";

interface RawPoint {
  lat: string | undefined;
  lon: string | undefined;
  ele: string | undefined;
  time: string | undefined;
  part: number;
}

interface RawTrack {
  name: string;
  type: string;
  parts: number;
  points: RawPoint[];
}

/** Elementos cuyo texto interesa, por su ruta dentro del documento. */
const TEXT_PATHS = new Set([
  "gpx/trk/name",
  "gpx/trk/type",
  "gpx/trk/trkseg/trkpt/ele",
  "gpx/trk/trkseg/trkpt/time",
]);

function readTracks(text: string): { creator: string | undefined; tracks: RawTrack[] } {
  const parser = new SaxesParser({ xmlns: true });
  const tracks: RawTrack[] = [];
  const stack: string[] = [];
  let creator: string | undefined;
  let track: RawTrack | undefined;
  let point: RawPoint | undefined;
  let path = "";
  let content: string | null = null;

  parser.on("opentag", (tag) => {
    if (stack.length === 0) {
      if (tag.local !== "gpx") throw unsupportedFile();
      creator = tag.attributes.creator?.value;
    }
    if (stack.length >= MAX_DEPTH) throw unreadableFile();
    stack.push(tag.local);
    path = stack.length <= 5 ? stack.join("/") : "";
    if (path === "gpx/trk") {
      track = { name: "", type: "", parts: 0, points: [] };
      tracks.push(track);
    } else if (path === "gpx/trk/trkseg") {
      track!.parts += 1;
    } else if (path === "gpx/trk/trkseg/trkpt") {
      point = {
        lat: tag.attributes.lat?.value,
        lon: tag.attributes.lon?.value,
        ele: undefined,
        time: undefined,
        part: track!.parts,
      };
      track!.points.push(point);
    }
    content = TEXT_PATHS.has(path) ? "" : null;
  });
  const append = (chunk: string) => {
    if (content !== null) content += chunk;
  };
  parser.on("text", append);
  parser.on("cdata", append);
  parser.on("closetag", () => {
    if (content !== null) {
      const value = content.trim();
      if (path === "gpx/trk/name") track!.name = value;
      else if (path === "gpx/trk/type") track!.type = value;
      else if (path === "gpx/trk/trkseg/trkpt/ele") point!.ele = value;
      else point!.time = value;
      content = null;
    }
    stack.pop();
    path = stack.length <= 5 ? stack.join("/") : "";
  });
  parser.on("error", () => {
    // El mensaje puede llevar fragmentos del archivo: no se conserva.
    throw unreadableFile();
  });
  parser.write(text).close();
  return { creator, tracks };
}

function parseTrack(raw: RawTrack, fromApp: boolean): ParsedRoute {
  const name = fromApp ? null : importedName(raw.name);
  const read: { point: TrackPoint; part: number }[] = [];
  let withTime = 0;
  for (const source of raw.points) {
    const time = parseInstant(source.time);
    if (time !== null) withTime += 1;
    const position = parseCoordinates(source.lat, source.lon);
    if (!position || time === null) continue;
    read.push({
      part: source.part,
      point: {
        ...position,
        time,
        altitude: parseAltitude(source.ele),
        accuracy: null,
        speed: null,
        bearing: null,
        segment: 0,
      },
    });
  }
  const discarded = raw.points.length - read.length;
  read.sort((a, b) => a.point.time - b.point.time);

  let segment = 0;
  let activeTime = 0;
  read.forEach(({ point, part }, i) => {
    const previous = read[i - 1];
    if (!previous) return;
    const gap = point.time - previous.point.time;
    if (part !== previous.part || gap > GAP) segment += 1;
    else activeTime += gap;
    point.segment = segment;
  });
  const points = read.map(({ point }) => point);

  const notice = checkPoints(
    raw.points.length,
    withTime,
    points.map((point) => point.time),
    [],
    activeTime,
  );
  if (notice) return { name, discarded, rejection: notice };
  return {
    name,
    discarded,
    route: {
      appId: null,
      name,
      notes: null,
      tags: [],
      activity: activityFromType(raw.type),
      start: points[0]!.time,
      end: points[points.length - 1]!.time,
      activeTime,
      points,
    },
  };
}

export function parseGpx(text: string): ParsedFile {
  const { creator, tracks } = readTracks(text);
  if (!tracks.length) throw noTracks();
  return {
    origin: "gpx",
    routes: tracks.map((track) => parseTrack(track, creator === APP_CREATOR)),
  };
}
