// GPX 1.1 con todos los puntos y un `trkseg` por tramo, compatible con el de la app.
import type { Activity } from "../calculations/types.ts";
import { localParts } from "./filename.ts";
import { BLOCK_POINTS, type ExportedRoute, isoInstant } from "./model.ts";

/** El importador solo descarta `trk/name` si el creador es la app. */
const CREATOR = "TolochaTracks-web";

const ACTIVITY: Record<Activity, { label: string; type: string }> = {
  correr: { label: "Correr", type: "running" },
  caminar: { label: "Caminar", type: "walking" },
  senderismo: { label: "Senderismo", type: "hiking" },
  bicicleta: { label: "Bicicleta", type: "cycling" },
  otras: { label: "Otras", type: "other" },
};

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** Ni siquiera como referencia los admite XML 1.0. */
const INVALID_XML = /[^\t\n\r\u{20}-\u{D7FF}\u{E000}-\u{FFFD}\u{10000}-\u{10FFFF}]/gu;
const ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&apos;",
  // Sin referencia, el lector lo convertiría en un salto de línea.
  "\r": "&#13;",
};

export const escapeXml = (text: string) =>
  text.replace(INVALID_XML, "").replace(/[&<>"'\r]/g, (char) => ENTITIES[char]!);

/** XML Schema no admite exponentes en un decimal. */
export function decimal(value: number): string {
  const text = String(value);
  const match = /^(-?)(\d)(?:\.(\d+))?e([-+]\d+)$/.exec(text);
  if (!match) return text;
  const [, sign, head, tail = "", exponent] = match;
  const digits = head + tail;
  const point = 1 + Number(exponent);
  if (point <= 0) return `${sign}0.${"0".repeat(-point)}${digits}`;
  return `${sign}${digits.padEnd(point, "0")}`;
}

/** Como el nombre que pone la app a las rutas. */
function automaticName({ activity, start }: ExportedRoute, timeZone: string): string {
  const at = localParts(new Date(Math.floor(start / 1000)), timeZone);
  const date = `${at.day} ${MONTHS[at.month - 1]} ${at.year}`;
  return `${ACTIVITY[activity].label} · ${date} · ${at.hour}:${at.minute}`;
}

export function* gpxBlocks(route: ExportedRoute, timeZone: string): Generator<string> {
  const { points, name, notes, tags, activity, start } = route;
  yield '<?xml version="1.0" encoding="UTF-8"?>\n' +
    `<gpx version="1.1" creator="${CREATOR}" xmlns="http://www.topografix.com/GPX/1/1"` +
    ' xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"' +
    ' xsi:schemaLocation="http://www.topografix.com/GPX/1/1' +
    ' http://www.topografix.com/GPX/1/1/gpx.xsd">\n' +
    "  <metadata>\n" +
    `    <name>${escapeXml(automaticName(route, timeZone))}</name>\n` +
    `    <time>${isoInstant(start)}</time>\n` +
    (tags.length ? `    <keywords>${escapeXml(tags.join(","))}</keywords>\n` : "") +
    "  </metadata>\n" +
    "  <trk>\n" +
    (name === null ? "" : `    <name>${escapeXml(name)}</name>\n`) +
    (notes === null ? "" : `    <desc>${escapeXml(notes)}</desc>\n`) +
    `    <type>${ACTIVITY[activity].type}</type>\n` +
    "    <trkseg>\n";

  let segment = points[0]?.segment;
  for (let from = 0; from < points.length; from += BLOCK_POINTS) {
    let block = "";
    for (const point of points.slice(from, from + BLOCK_POINTS)) {
      if (point.segment !== segment) {
        block += "    </trkseg>\n    <trkseg>\n";
        segment = point.segment;
      }
      block +=
        `      <trkpt lat="${decimal(point.lat)}" lon="${decimal(point.lon)}">` +
        (point.altitude === null ? "" : `<ele>${decimal(point.altitude)}</ele>`) +
        `<time>${isoInstant(point.time)}</time></trkpt>\n`;
    }
    yield block;
  }
  yield "    </trkseg>\n  </trk>\n</gpx>\n";
}
