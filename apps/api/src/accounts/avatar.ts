import type { Actor } from "../activity/client.ts";
import { record } from "../activity/record.ts";
import { unauthenticated } from "../auth/errors.ts";
import type { Database } from "../db/database.ts";
import { withoutData } from "../db/without-data.ts";
import { AppError } from "../errors.ts";
import { withAccountLock } from "../tracks/lock.ts";
import { avatarProblem, type AvatarProblem } from "./avatar-image.ts";

const PROBLEMS: Record<AvatarProblem, string> = {
  formato: "El avatar debe ser un JPEG completo",
  medidas: "El avatar debe medir 256 × 256 píxeles",
  datos: "El avatar no puede llevar metadatos, comentarios ni datos añadidos",
};

/** Instante en que se guardó el avatar, o nulo si no hay. */
export async function avatarSavedAt(db: Database, accountId: number): Promise<Date | null> {
  const row = await db
    .selectFrom("avatares")
    .select("guardado_en")
    .where("cuenta_id", "=", accountId)
    .executeTakeFirst();
  return row?.guardado_en ?? null;
}

export async function loadAvatar(db: Database, accountId: number): Promise<Buffer> {
  const row = await db
    .selectFrom("avatares")
    .select("datos")
    .where("cuenta_id", "=", accountId)
    .executeTakeFirst();
  if (!row) throw new AppError(404, "NOT_FOUND", "No tienes avatar");
  return row.datos;
}

/** Guarda el avatar y su entrada en la misma transacción. */
export async function saveAvatar(
  db: Database,
  accountId: number,
  data: Buffer,
  now: Date,
  actor: Actor,
): Promise<void> {
  const problem = avatarProblem(data);
  if (problem) throw new AppError(400, "INVALID_AVATAR", PROBLEMS[problem]);
  const values = { datos: data, guardado_en: now };
  try {
    await withAccountLock(db, accountId, async (trx) => {
      const account = await trx
        .selectFrom("cuentas")
        .select("id")
        .where("id", "=", accountId)
        .executeTakeFirst();
      // La cuenta se ha eliminado mientras llegaba la imagen.
      if (!account) throw unauthenticated();
      await trx
        .insertInto("avatares")
        .values({ cuenta_id: accountId, ...values })
        .onDuplicateKeyUpdate(values)
        .execute();
      await record(trx, accountId, now, {
        tipo: "cuenta",
        suceso: "avatar",
        actor,
      });
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    withoutData("guardar el avatar")(error);
  }
}

export async function removeAvatar(
  db: Database,
  accountId: number,
  now: Date,
  actor: Actor,
): Promise<void> {
  await withAccountLock(db, accountId, async (trx) => {
    const removed = await trx
      .deleteFrom("avatares")
      .where("cuenta_id", "=", accountId)
      .executeTakeFirst();
    if (Number(removed.numDeletedRows) > 0) {
      await record(trx, accountId, now, {
        tipo: "cuenta",
        suceso: "avatar_quitado",
        actor,
      });
    }
  });
}
