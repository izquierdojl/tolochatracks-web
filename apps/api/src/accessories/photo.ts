// La foto de cada accesorio: guardar, sustituir, consultar y quitar.
import type { Actor } from "../activity/client.ts";
import { record } from "../activity/record.ts";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import { jpegProblem, type JpegProblem } from "../images/jpeg.ts";
import { withAccountLock } from "../tracks/lock.ts";
import { loadAccessory, type AccessoryView } from "./accessories.ts";
import { accessoryNotFound } from "./common.ts";
import { MAX_PHOTO_SIDE } from "./names.ts";

const PROBLEMS: Record<JpegProblem, string> = {
  formato: "La foto debe ser un JPEG completo",
  medidas: `La foto debe medir de 1 a ${MAX_PHOTO_SIDE} píxeles por lado`,
  datos: "La foto no puede llevar metadatos, comentarios ni datos añadidos",
};

export const photoProblem = (data: Buffer): JpegProblem | null =>
  jpegProblem(data, (width, height) => width >= 1 && height >= 1 && width <= MAX_PHOTO_SIDE && height <= MAX_PHOTO_SIDE);

async function ownAccessory(
  db: Database,
  accountId: number,
  id: number,
): Promise<{ id: number; modelo: string }> {
  const row = await db
    .selectFrom("accesorios")
    .select(["id", "modelo"])
    .where("id", "=", id)
    .where("cuenta_id", "=", accountId)
    .executeTakeFirst();
  if (!row) throw accessoryNotFound();
  return row;
}

export async function loadAccessoryPhoto(
  db: Database,
  accountId: number,
  id: number,
): Promise<Buffer> {
  await ownAccessory(db, accountId, id);
  const row = await db
    .selectFrom("accesorios_fotos")
    .select("datos")
    .where("accesorio_id", "=", id)
    .executeTakeFirst();
  if (!row) throw new AppError(404, "NOT_FOUND", "El accesorio no tiene foto");
  return row.datos;
}

export async function saveAccessoryPhoto(
  db: Database,
  accountId: number,
  id: number,
  data: Buffer,
  now: Date,
  actor: Actor,
): Promise<AccessoryView> {
  return withAccountLock(db, accountId, async (trx) => {
    const accessory = await ownAccessory(trx, accountId, id);
    const problem = photoProblem(data);
    if (problem) throw new AppError(400, "INVALID_PHOTO", PROBLEMS[problem]);
    const values = { datos: data, guardada_en: now };
    await trx
      .insertInto("accesorios_fotos")
      .values({ accesorio_id: id, ...values })
      .onDuplicateKeyUpdate(values)
      .execute();
    await record(trx, accountId, now, {
      tipo: "accesorio",
      suceso: "foto",
      actor,
      datos: { modelo: accessory.modelo },
    });
    return loadAccessory(trx, accountId, id);
  });
}

export async function removeAccessoryPhoto(
  db: Database,
  accountId: number,
  id: number,
  now: Date,
  actor: Actor,
): Promise<void> {
  await withAccountLock(db, accountId, async (trx) => {
    const accessory = await ownAccessory(trx, accountId, id);
    const removed = await trx
      .deleteFrom("accesorios_fotos")
      .where("accesorio_id", "=", id)
      .executeTakeFirst();
    if (Number(removed.numDeletedRows) > 0) {
      await record(trx, accountId, now, {
        tipo: "accesorio",
        suceso: "foto_quitada",
        actor,
        datos: { modelo: accessory.modelo },
      });
    }
  });
}
