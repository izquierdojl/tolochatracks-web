// La papelera. Las escrituras, siempre con la cuenta bloqueada.
import { type Actor, SYSTEM_ACTOR } from "../activity/client.ts";
import type { RouteActivityRow } from "../activity/events.ts";
import { appendRoutes, record } from "../activity/record.ts";
import type { Activity } from "../calculations/types.ts";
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

interface RouteInfo {
  id: number;
  inicio: Date;
  actividad: Activity;
  nombre: string | null;
}

const INFO_COLUMNS = ["id", "inicio", "actividad", "nombre"] as const;

function ordered(rows: RouteInfo[], ids: number[]): RouteInfo[] {
  const map = new Map(rows.map((row) => [row.id, row]));
  return ids.flatMap((id) => {
    const row = map.get(id);
    return row ? [row] : [];
  });
}

const toRow = (route: RouteInfo, rutaId: number | null = route.id): RouteActivityRow => ({
  rutaId,
  inicio: route.inicio,
  actividad: route.actividad,
  nombre: route.nombre,
});

const deletedRow = (route: { inicio: Date; actividad: Activity }): RouteActivityRow => ({
  rutaId: null,
  inicio: route.inicio,
  actividad: route.actividad,
  nombre: null,
  datos: null,
});

export async function sendToTrash(
  trx: Database,
  accountId: number,
  ids: number[],
  now: Date,
  actor: Actor,
) {
  await requireAll(visibleRoutes(trx, accountId), ids);
  const rows = await visibleRoutes(trx, accountId)
    .select(INFO_COLUMNS)
    .where("id", "in", ids)
    .execute();
  await trx
    .updateTable("rutas")
    .set({ eliminada_en: now })
    .where("cuenta_id", "=", accountId)
    .where("id", "in", ids)
    .execute();
  await record(trx, accountId, now, {
    tipo: "ruta",
    suceso: "papelera",
    actor,
    rutas: ordered(rows, ids).map((route) => toRow(route)),
  });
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

/** Restaura y anota la entrada; la importación usa `restoreRoutes` y anota la suya. */
export async function restoreRoutesRecorded(
  trx: Database,
  accountId: number,
  ids: number[],
  now: Date,
  actor: Actor,
): Promise<void> {
  await restoreRoutes(trx, accountId, ids, now);
  const rows = await visibleRoutes(trx, accountId)
    .select(INFO_COLUMNS)
    .where("id", "in", ids)
    .execute();
  await record(trx, accountId, now, {
    tipo: "ruta",
    suceso: "restaurada",
    actor,
    rutas: ordered(rows, ids).map((route) => toRow(route)),
  });
}

/**
 * Borra los textos de las rutas eliminadas en las entradas del registro, sin
 * tener que analizar cada tipo de entrada.
 */
async function eraseRouteTexts(trx: Database, accountId: number, ids: number[]): Promise<void> {
  if (!ids.length) return;
  const affectedEntries = await trx
    .selectFrom("registro_rutas")
    .innerJoin("registro", "registro.id", "registro_rutas.entrada_id")
    .select("registro_rutas.entrada_id")
    .distinct()
    .where("registro.cuenta_id", "=", accountId)
    .where("registro_rutas.ruta_id", "in", ids)
    .execute();
  const entryIds = affectedEntries.map((row) => row.entrada_id);
  if (entryIds.length) {
    await trx
      .updateTable("registro")
      .set({ archivo: null })
      .where("cuenta_id", "=", accountId)
      .where("tipo", "=", "importacion")
      .where("id", "in", entryIds)
      .execute();
  }
  await trx
    .updateTable("registro_rutas")
    .set({ nombre: null, datos: null })
    .where("ruta_id", "in", ids)
    .where((eb) =>
      eb(
        "entrada_id",
        "in",
        eb.selectFrom("registro").select("id").where("cuenta_id", "=", accountId),
      ),
    )
    .execute();

  const batches = await trx
    .selectFrom("registro_rutas")
    .innerJoin("registro", "registro.id", "registro_rutas.entrada_id")
    .select("registro_rutas.entrada_id")
    .distinct()
    .where("registro.cuenta_id", "=", accountId)
    .where("registro.tipo", "in", ["etiqueta", "accesorio"])
    .where("registro.suceso", "=", "lote")
    .where("registro_rutas.ruta_id", "in", ids)
    .execute();
  for (const { entrada_id } of batches) {
    const remaining = await trx
      .selectFrom("registro_rutas")
      .select("posicion")
      .where("entrada_id", "=", entrada_id)
      .where("ruta_id", "is not", null)
      .where("ruta_id", "not in", ids)
      .limit(1)
      .executeTakeFirst();
    if (!remaining) {
      await trx
        .updateTable("registro")
        .set({ datos: null })
        .where("id", "=", entrada_id)
        .where("cuenta_id", "=", accountId)
        .execute();
    }
  }
}

/**
 * Único código que borra rutas. Primero se limpian los textos del registro y
 * después las filas; al borrar, la clave deja `ruta_id` nulo. Devuelve las
 * filas eliminadas para poder anotarlas.
 */
async function destroyRoutes(
  trx: Database,
  accountId: number,
  ids: number[],
): Promise<{ inicio: Date; actividad: Activity; original_id: number; trazado_id: number }[]> {
  if (!ids.length) return [];
  await eraseRouteTexts(trx, accountId, ids);
  const own = trx.selectFrom("rutas").where("cuenta_id", "=", accountId).where("id", "in", ids);
  const rows = await own
    .select(["inicio", "actividad", "original_id", "trazado_id"])
    .execute();
  await trx.deleteFrom("rutas").where("cuenta_id", "=", accountId).where("id", "in", ids).execute();
  const files = new Set(rows.flatMap((row) => [row.trazado_id, row.original_id]));
  for (const file of files) await deleteUnusedFile(trx, accountId, file);
  return rows;
}

export async function destroyOne(
  trx: Database,
  accountId: number,
  id: number,
  now: Date,
  actor: Actor,
) {
  const found = await trashedRoutes(trx, accountId, now)
    .select("rutas.id")
    .where("rutas.id", "=", id)
    .executeTakeFirst();
  if (!found) throw routeNotFound();
  const rows = await destroyRoutes(trx, accountId, [id]);
  if (rows.length) {
    await record(trx, accountId, now, {
      tipo: "ruta",
      suceso: "eliminada",
      actor,
      rutas: rows.map(deletedRow),
    });
  }
}

/** Vacía la papelera y devuelve cuántas rutas tenía. */
export async function emptyTrash(
  trx: Database,
  accountId: number,
  now: Date,
  actor: Actor,
): Promise<number> {
  const rows = await trashedRoutes(trx, accountId, now).select("rutas.id").execute();
  const destroyed = await destroyRoutes(
    trx,
    accountId,
    rows.map((row) => row.id),
  );
  if (destroyed.length) {
    await record(trx, accountId, now, {
      tipo: "ruta",
      suceso: "papelera_vaciada",
      actor,
      rutas: destroyed.map(deletedRow),
    });
  }
  return rows.length;
}

/** Las caducadas de una cuenta, antes de importar en ella. */
export async function destroyExpired(trx: Database, accountId: number, now: Date): Promise<void> {
  const rows = await expiredRoutes(trx, now)
    .select("rutas.id")
    .where("rutas.cuenta_id", "=", accountId)
    .execute();
  const destroyed = await destroyRoutes(
    trx,
    accountId,
    rows.map((row) => row.id),
  );
  if (destroyed.length) {
    await record(trx, accountId, now, {
      tipo: "ruta",
      suceso: "caducada",
      actor: SYSTEM_ACTOR,
      rutas: destroyed.map(deletedRow),
    });
  }
}

/**
 * Elimina las caducadas de todas las cuentas, una por transacción, comprobando
 * cada vez que sigue caducada. Si una falla, sigue con las demás. Las de una
 * misma cuenta y pasada comparten entrada. Devuelve cuántas ha borrado, cuántas
 * han fallado y el primer error.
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
  const entries = new Map<number, number>();
  for (const { id, cuenta_id } of pending) {
    if (stopping()) break;
    try {
      purged += await withAccountLock(db, cuenta_id, async (trx) => {
        const at = now();
        const still = await expiredRoutes(trx, at)
          .select("rutas.id")
          .where("rutas.id", "=", id)
          .where("rutas.cuenta_id", "=", cuenta_id)
          .executeTakeFirst();
        if (!still) return 0;
        const destroyed = await destroyRoutes(trx, cuenta_id, [id]);
        if (!destroyed.length) return 0;
        const row = deletedRow(destroyed[0]!);
        const entryId = entries.get(cuenta_id);
        if (entryId !== undefined) {
          const exists = await trx
            .selectFrom("registro")
            .select("id")
            .where("id", "=", entryId)
            .where("cuenta_id", "=", cuenta_id)
            .executeTakeFirst();
          if (exists) {
            await appendRoutes(trx, entryId, [row]);
            return 1;
          }
        }
        const newEntry = await record(trx, cuenta_id, at, {
          tipo: "ruta",
          suceso: "caducada",
          actor: SYSTEM_ACTOR,
          rutas: [row],
        });
        entries.set(cuenta_id, newEntry);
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
