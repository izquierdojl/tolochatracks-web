// La foto se prepara en el navegador: el original no se envía nunca.
import { stripMetadata } from "./jpeg.ts";

const SIZE = 256;
const QUALITY = 0.85;
const MAX_BYTES = 25 * 1024 * 1024;

const unreadable = () =>
  new Error("No se puede leer esa imagen. Prueba con una foto en JPEG o PNG.");

/** El cuadrado central, derecho, a 256 × 256, en JPEG y sin datos ocultos. */
export async function prepareAvatar(file: File): Promise<Blob> {
  if (file.size > MAX_BYTES) throw new Error("La foto no puede superar 25 MB.");
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
    throw unreadable();
  });
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext("2d")!;
  // Las transparencias pasan a blanco: JPEG no las admite.
  context.fillStyle = "white";
  context.fillRect(0, 0, SIZE, SIZE);
  context.imageSmoothingQuality = "high";
  const side = Math.min(bitmap.width, bitmap.height);
  const x = (bitmap.width - side) / 2;
  const y = (bitmap.height - side) / 2;
  context.drawImage(bitmap, x, y, side, side, 0, 0, SIZE, SIZE);
  bitmap.close();

  const blob = await new Promise<Blob | null>((done) =>
    canvas.toBlob(done, "image/jpeg", QUALITY),
  );
  if (!blob) throw unreadable();
  const clean = stripMetadata(new Uint8Array(await blob.arrayBuffer()));
  return new Blob([clean], { type: "image/jpeg" });
}
