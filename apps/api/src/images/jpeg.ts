/**
 * Comprueba que un archivo es un JPEG completo sin datos añadidos, recorriendo
 * sus segmentos sin decodificar los píxeles. Las medidas las juzga quien llama.
 */
export type JpegProblem = "formato" | "medidas" | "datos";

const SOI = 0xd8;
const EOI = 0xd9;
const SOS = 0xda;
const DQT = 0xdb;
const DRI = 0xdd;
const DHT = 0xc4;
const APP0 = 0xe0;
const COM = 0xfe;
const SOF = new Set([0xc0, 0xc1, 0xc2]);
const isRestart = (marker: number) => marker >= 0xd0 && marker <= 0xd7;
/** Metadatos de la aplicación (`APP1` a `APP15`) y comentarios. */
const isHidden = (marker: number) => (marker > APP0 && marker <= 0xef) || marker === COM;

/** `APP0` de JFIF con su longitud mínima: ni miniatura ni bytes de más. */
const isPlainJfif = (body: Buffer) =>
  body.length === 14 &&
  body.toString("latin1", 0, 5) === "JFIF\0" &&
  body[12] === 0 &&
  body[13] === 0;

/** Las tablas ocupan exactamente su segmento, sin hueco donde esconder nada. */
function fillsTables(body: Buffer, size: (at: number) => number): boolean {
  let at = 0;
  while (at < body.length) at += size(at);
  return body.length > 0 && at === body.length;
}

/** `measures` recibe ancho y alto del marco y dice si se admiten. */
export function jpegProblem(
  data: Buffer,
  measures: (width: number, height: number) => boolean,
): JpegProblem | null {
  if (data[0] !== 0xff || data[1] !== SOI) return "formato";
  let at = 2;
  let frame = false;
  let scan = false;
  let jfif = false;

  for (;;) {
    if (data[at] !== 0xff) return "formato";
    const marker = data[at + 1];
    if (marker === undefined) return "formato";
    at += 2;
    if (marker === EOI) {
      if (!scan) return "formato";
      return at === data.length ? null : "datos";
    }
    if (isHidden(marker)) return "datos";
    if (marker !== APP0 && marker !== DQT && marker !== DHT && marker !== DRI && marker !== SOS) {
      if (!SOF.has(marker)) return "formato";
    }

    if (at + 2 > data.length) return "formato";
    const length = data.readUInt16BE(at);
    if (length < 2 || at + length > data.length) return "formato";
    const body = data.subarray(at + 2, at + length);
    at += length;

    if (marker === APP0) {
      if (jfif || !isPlainJfif(body)) return "datos";
      jfif = true;
    } else if (marker === DQT) {
      // Precisión y número de tabla, y 64 valores de 1 o 2 bytes.
      if (!fillsTables(body, (i) => 1 + 64 * (body[i]! >> 4 ? 2 : 1))) return "formato";
    } else if (marker === DHT) {
      // Clase y número de tabla, 16 recuentos y un símbolo por cada uno.
      const symbols = (i: number) => body.subarray(i + 1, i + 17).reduce((sum, n) => sum + n, 0);
      if (!fillsTables(body, (i) => 17 + symbols(i))) return "formato";
    } else if (marker === DRI) {
      if (body.length !== 2) return "formato";
    } else if (marker === SOS) {
      if (!frame || body.length !== 4 + 2 * (body[0] ?? 0)) return "formato";
      scan = true;
      // Datos comprimidos: siguen hasta un marcador que no sea de reinicio.
      while (at < data.length) {
        const next = data[at + 1];
        if (data[at] !== 0xff) at += 1;
        else if (next === 0 || (next !== undefined && isRestart(next))) at += 2;
        else break;
      }
    } else {
      const components = body[5];
      if (frame || (components !== 1 && components !== 3)) return "formato";
      if (body.length !== 6 + 3 * components) return "formato";
      if (!measures(body.readUInt16BE(3), body.readUInt16BE(1))) return "medidas";
      frame = true;
    }
  }
}
