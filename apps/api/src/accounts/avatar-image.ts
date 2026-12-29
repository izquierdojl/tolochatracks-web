import { jpegProblem, type JpegProblem } from "../images/jpeg.ts";

/**
 * Comprueba que un archivo es un JPEG completo de 256 × 256 sin datos añadidos,
 * recorriendo sus segmentos sin decodificar los píxeles.
 */
export const AVATAR_SIZE = 256;
export const AVATAR_MAX_BYTES = 128 * 1024;

export type AvatarProblem = JpegProblem;

export const avatarProblem = (data: Buffer): AvatarProblem | null =>
  jpegProblem(data, (width, height) => width === AVATAR_SIZE && height === AVATAR_SIZE);
