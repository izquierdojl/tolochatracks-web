// La papelera. Las escrituras, siempre con la cuenta bloqueada.
import type { Database } from "../db/database.ts";
import { deleteUnusedFile } from "../imports/files.ts";
import { type Cursor, LISTED_COLUMNS, listedRoutes, PAGE_SIZE, encodeCursor } from "./list.ts";
import { withAccountLock } from "./lock.ts";
import {
  expiredRoutes,
  requireAll,
  routeNotFound,
  TRASH_MS,
  trashedRoutes,
  visibleRoutes,
} from "./scope.ts";

export async function sendToTrash(trx: Database, accountId: number, ids: number[], now: Date) {
  await requireAll(visibleRoutes(trx, accountId), ids);
  await trx
    .updateTable("rutas")
    .set({ eliminada_en: now })
    .where("cuenta_id", "=", accountId)
    .where("id", "in", ids)
    .execute();
}

export async function restoreRoutes(trx: Database, accountId: number, ids: number[], now: Date) {
  await requireAll(trashedRoutes(trx, accountId, now), ids);
  await trx
    .updateTable("rutas")
    .set({ eliminada_en: null })
    .where("cuenta_id", "=", accountId)
    .where("id", "in", ids)
    .execute();
}

/**
 * Único código que borra rutas. Primero las filas y después sus archivos: al
 * revés, la cascada se llevaría las demás rutas que comparten el original.
 */
async function destroyRoutes(trx: Database, accountId: number, ids: number[]): Promise<void> {
  if (!ids.length) return;
  const own = trx.selectFrom("rutas").where("cuenta_id", "=", accountId).where("id", "in", ids);
  const rows = await own.select(["original_id", "trazado_id"]).execute();
  await trx.deleteFrom("rutas").where("cuenta_id", "=", accountId).where("id", "in", ids).execute();
  const files = new Set(rows.flatMap((row) => [row.trazado_id, row.original_id]));
  for (const file of files) await deleteUnusedFile(trx, accountId, file);
}

export async function destroyOne(trx: Database, accountId: number, id: number, now: Date) {
  const found = await trashedRoutes(trx, accountId, now)
    .select("rutas.id")
    .where("rutas.id", "=", id)
    .executeTakeFirst();
  if (!found) throw routeNotFound();
  await destroyRoutes(trx, accountId, [id]);
}

/** Vacía la papelera y devuelve cuántas rutas tenía. */
export async function emptyTrash(trx: Database, accountId: number, now: Date): Promise<number> {
  const rows = await trashedRoutes(trx, accountId, now).select("rutas.id").execute();
  await destroyRoutes(
    trx,
    accountId,
    rows.map((row) => row.id),
  );
  return rows.length;
}

/** Las caducadas de una cuenta, antes de importar en ella. */
export async function destroyExpired(trx: Database, accountId: number, now: Date): Promise<void> {
  const rows = await expiredRoutes(trx, now)
    .select("rutas.id")
    .where("rutas.cuenta_id", "=", accountId)
    .execute();
  await destroyRoutes(
    trx,
    accountId,
    rows.map((row) => row.id),
  );
}

/**
 * Elimina las caducadas de todas las cuentas, una por transacción, comprobando
 * cada vez que sigue caducada. Si una falla, sigue con las demás. Devuelve cuántas
 * ha borrado, cuántas han fallado y el primer error.
 */
export async function purgeExpired(
  db: Database,
  now: () => Date,
  stopping: () => boolean = () => false,
): Promise<{ purged: number; failed: number; error?: unknown }> {
  const pending = await expiredRoutes(db, now())
    .select(["rutas.id", "rutas.cuenta_id"])
    .orderBy("rutas.id")
    .execute();
  let purged = 0;
  let failed = 0;
  let error: unknown;
  for (const { id, cuenta_id } of pending) {
    if (stopping()) break;
    try {
      purged += await withAccountLock(db, cuenta_id, async (trx) => {
        const still = await expiredRoutes(trx, now())
          .select("rutas.id")
          .where("rutas.id", "=", id)
          .where("rutas.cuenta_id", "=", cuenta_id)
          .executeTakeFirst();
        if (!still) return 0;
        await destroyRoutes(trx, cuenta_id, [id]);
        return 1;
      });
    } catch (cause) {
      error ??= cause;
      failed += 1;
    }
  }
  return { purged, failed, error };
}

/** De la borrada más recientemente a la más antigua. */
export async function listTrash(db: Database, accountId: number, now: Date, cursor?: Cursor) {
  let query = trashedRoutes(db, accountId, now);
  if (cursor) {
    query = query.where((eb) =>
      eb.or([
        eb("eliminada_en", "<", cursor.start),
        eb.and([eb("eliminada_en", "=", cursor.start), eb("id", "<", cursor.id)]),
      ]),
    );
  }
  const rows = await query
    .select([...LISTED_COLUMNS, "origen", "eliminada_en"])
    .orderBy("eliminada_en", "desc")
    .orderBy("id", "desc")
    .limit(PAGE_SIZE + 1)
    .execute();
  const { total } = await trashedRoutes(db, accountId, now)
    .select((eb) => eb.fn.countAll().as("total"))
    .executeTakeFirstOrThrow();

  const page = rows.slice(0, PAGE_SIZE);
  const last = page[page.length - 1];
  const listed = await listedRoutes(db, accountId, page);
  return {
    rutas: page.map((row, i) => ({
      ...listed[i]!,
      origen: row.origen,
      eliminadaEn: row.eliminada_en!.toISOString(),
      caducaEn: new Date(row.eliminada_en!.getTime() + TRASH_MS).toISOString(),
    })),
    siguiente:
      rows.length > PAGE_SIZE && last
        ? encodeCursor({ start: last.eliminada_en!, id: last.id })
        : null,
    total: Number(total),
  };
}
