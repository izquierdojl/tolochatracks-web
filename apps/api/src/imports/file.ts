// Reconoce el formato por el contenido y decodifica el texto.
import { cleanName, length } from "../tags/names.ts";
import { unreadableFile, unsupportedFile } from "./errors.ts";
import { parseGpx } from "./gpx.ts";
import { parseJson } from "./json.ts";
import type { ParsedFile } from "./model.ts";

/** Bastan para la declaración XML. */
const DECLARATION_BYTES = 200;
const DECLARED_ENCODING = /^<\?xml\s[^>]*?encoding\s*=\s*["']([A-Za-z][\w.-]*)["']/;

function byteOrderMark(file: Buffer): string | undefined {
  if (file[0] === 0xef && file[1] === 0xbb && file[2] === 0xbf) return "utf-8";
  if (file[0] === 0xff && file[1] === 0xfe) return "utf-16le";
  if (file[0] === 0xfe && file[1] === 0xff) return "utf-16be";
  return undefined;
}

function decode(file: Buffer, encoding: string): string {
  try {
    // Quita la marca de orden de bytes. Una codificación desconocida también falla.
    return new TextDecoder(encoding, { fatal: true }).decode(file);
  } catch {
    throw unreadableFile();
  }
}

/** Primer carácter que no es espacio, sin decodificar el archivo entero. */
function firstCharacter(file: Buffer, mark: string | undefined): string | undefined {
  const step = mark?.startsWith("utf-16") ? 2 : 1;
  for (let i = mark === "utf-8" ? 3 : step === 2 ? 2 : 0; i < file.length; i += step) {
    const code = mark === "utf-16be" ? file[i + 1]! : file[i]!;
    if (![0x20, 0x09, 0x0a, 0x0d].includes(code)) return String.fromCharCode(code);
  }
  return undefined;
}

export const MAX_FILE_NAME_LENGTH = 255;

/** La cabecera llega codificada con `encodeURIComponent`; si no vale, se ignora. */
export function fileNameFromHeader(value: string | undefined): string | null {
  if (!value) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return null;
  }
  const cleaned = cleanName(decoded);
  if (!cleaned) return null;
  const cut =
    length(cleaned) <= MAX_FILE_NAME_LENGTH
      ? cleaned
      : [...cleaned].slice(0, MAX_FILE_NAME_LENGTH).join("").trim();
  return cut || null;
}

export function parseFile(file: Buffer): ParsedFile {
  const mark = byteOrderMark(file);
  const first = firstCharacter(file, mark);
  if (first === "{") return parseJson(decode(file, mark ?? "utf-8"));
  if (first === "<") {
    const declared = DECLARED_ENCODING.exec(file.toString("latin1", 0, DECLARATION_BYTES))?.[1];
    return parseGpx(decode(file, mark ?? declared ?? "utf-8"));
  }
  throw unsupportedFile();
}
