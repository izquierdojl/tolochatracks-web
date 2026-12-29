// La foto se prepara en el navegador: entera, reducida y sin datos ocultos.
import { stripMetadata } from "../account/jpeg.ts";

export const MAX_PHOTO_SIDE = 1024;
export const MAX_PHOTO_BYTES = 512 * 1024;
const REDUCED_SIDE = 768;
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const QUALITIES = [0.85, 0.7, 0.5];

export const PASTE_NO_IMAGE =
  "El portapapeles no trae una imagen. Copia la imagen desde la página (botón derecho, «Copiar imagen») y pégala; una dirección no se descarga.";

const unreadable = () =>
  new Error("No se puede leer esa imagen. Prueba con una foto en JPEG o PNG.");

async function encode(bitmap: ImageBitmap, maxSide: number, quality: number): Promise<Blob> {
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d")!;
  // Las transparencias pasan a blanco: JPEG no las admite.
  context.fillStyle = "white";
  context.fillRect(0, 0, width, height);
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((done) =>
    canvas.toBlob(done, "image/jpeg", quality),
  );
  if (!blob) throw unreadable();
  const clean = stripMetadata(new Uint8Array(await blob.arrayBuffer()));
  return new Blob([clean], { type: "image/jpeg" });
}

/** Reducida sin recortar ni ampliar, con fondo blanco y sin metadatos. */
export async function preparePhoto(file: File): Promise<Blob> {
  if (file.size > MAX_FILE_BYTES) throw new Error("La foto no puede superar 25 MB.");
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
    throw unreadable();
  });
  try {
    const first = Math.min(Math.max(bitmap.width, bitmap.height), MAX_PHOTO_SIDE);
    const sides = first > REDUCED_SIDE ? [first, REDUCED_SIDE] : [first];
    for (const side of sides) {
      for (const quality of QUALITIES) {
        const blob = await encode(bitmap, side, quality);
        if (blob.size <= MAX_PHOTO_BYTES) return blob;
      }
    }
    throw new Error("La foto no se ha podido reducir por debajo de 512 KiB.");
  } finally {
    bitmap.close();
  }
}

/** El primer archivo de imagen del portapapeles, si lo hay. */
export function pastedImage(data: DataTransfer | null): File | null {
  if (!data) return null;
  for (const file of Array.from(data.files ?? [])) {
    if (file.type.startsWith("image/")) return file;
  }
  for (const item of Array.from(data.items ?? [])) {
    if (item.kind !== "file" || !item.type.startsWith("image/")) continue;
    const file = item.getAsFile();
    if (file) return file;
  }
  return null;
}
