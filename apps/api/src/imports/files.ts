// Archivos comprimidos y guardados en partes, para no depender de
// `max_allowed_packet` al escribirlos, copiarlos ni restaurarlos.
import { promisify } from "node:util";
import { gunzip, gzip } from "node:zlib";
import type { Database } from "../db/database.ts";
import type { FileKind } from "../db/schema.ts";

const compress = promisify(gzip);
const decompress = promisify(gunzip);
const PART_BYTES = 1024 * 1024;

export interface PackedFile {
  bytes: number;
  data: Buffer;
}

/** Fuera de la transacción: comprimir no necesita la base de datos. */
export const pack = async (content: Buffer): Promise<PackedFile> => ({
  bytes: content.length,
  data: await compress(content),
});

export async function saveFile(
  db: Database,
  accountId: number,
  kind: FileKind,
  file: PackedFile,
  now: Date,
): Promise<number> {
  const { insertId } = await db
    .insertInto("archivos")
    .values({ cuenta_id: accountId, tipo: kind, bytes: file.bytes, creado_en: now })
    .executeTakeFirstOrThrow();
  const id = Number(insertId);
  for (let part = 0; part * PART_BYTES < file.data.length; part++) {
    const datos = file.data.subarray(part * PART_BYTES, (part + 1) * PART_BYTES);
    await db.insertInto("archivos_partes").values({ archivo_id: id, numero: part, datos }).execute();
  }
  return id;
}

export async function loadFile(db: Database, accountId: number, id: number): Promise<Buffer> {
  const parts = await db
    .selectFrom("archivos_partes")
    .innerJoin("archivos", "archivos.id", "archivos_partes.archivo_id")
    .select("datos")
    .where("archivos.id", "=", id)
    .where("archivos.cuenta_id", "=", accountId)
    .orderBy("numero")
    .execute();
  return decompress(Buffer.concat(parts.map((part) => part.datos)));
}

/**
 * Único punto que borra archivos. Las claves están en cascada: hay que llamarlo
 * después de apuntar la ruta a los nuevos, o se borraría con ellos. Un archivo
 * que todavía use alguna ruta se conserva.
 */
export async function deleteUnusedFile(db: Database, accountId: number, id: number): Promise<void> {
  const used = await db
    .selectFrom("rutas")
    .select("id")
    .where("cuenta_id", "=", accountId)
    .where((eb) => eb.or([eb("original_id", "=", id), eb("trazado_id", "=", id)]))
    .limit(1)
    .executeTakeFirst();
  if (used) return;
  await db.deleteFrom("archivos").where("id", "=", id).where("cuenta_id", "=", accountId).execute();
}
