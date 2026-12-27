// El codificador del navegador puede añadir un perfil de color o un EXIF, que la
// API rechaza.

const SOS = 0xda;
const EOI = 0xd9;
const COM = 0xfe;
/** `APP1` a `APP15` y los comentarios. */
const isMetadata = (marker: number) => (marker >= 0xe1 && marker <= 0xef) || marker === COM;
const isStandalone = (marker: number) => marker >= 0xd0 && marker <= EOI;

/** Copia de un JPEG sin sus metadatos. Lo demás no se toca. */
export function stripMetadata(data: Uint8Array): Uint8Array<ArrayBuffer> {
  const kept: Uint8Array[] = [data.subarray(0, 2)];
  let at = 2;
  while (at + 1 < data.length) {
    const marker = data[at + 1]!;
    let end = at + 2;
    if (data[at] !== 0xff) break;
    if (!isStandalone(marker)) {
      end += (data[end]! << 8) | data[end + 1]!;
      // Con los datos comprimidos que le siguen.
      if (marker === SOS) {
        while (end < data.length) {
          const next = data[end + 1]!;
          if (data[end] !== 0xff) end += 1;
          else if (next === 0 || (next >= 0xd0 && next <= 0xd7)) end += 2;
          else break;
        }
      }
    }
    if (!isMetadata(marker)) kept.push(data.subarray(at, end));
    at = end;
  }
  // Lo que no se entienda se deja como está: lo juzga la API.
  kept.push(data.subarray(at));

  const clean = new Uint8Array(kept.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of kept) {
    clean.set(part, offset);
    offset += part.length;
  }
  return clean;
}
