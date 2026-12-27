import { AppError } from "../errors.ts";

/** Fallos del archivo completo: no se guarda nada de él. Nunca llevan su contenido. */
export const unsupportedFile = () =>
  new AppError(422, "UNSUPPORTED_FILE", "El archivo no es un JSON de TolochaTracks ni un GPX");

export const unreadableFile = () =>
  new AppError(422, "UNREADABLE_FILE", "El archivo está dañado o mal formado");

export const noTracks = () =>
  new AppError(422, "NO_TRACKS", "El GPX no contiene ningún recorrido grabado (track)");
