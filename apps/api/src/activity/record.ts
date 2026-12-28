// Escribir una entrada y sus rutas dentro de la transacción de quien llama.
import type { Database } from "../db/database.ts";
import type { ActivityEvent, RouteActivityRow } from "./events.ts";

const BATCH = 500;

const json = (value: unknown): string | null =>
  value === undefined || value === null ? null : JSON.stringify(value);

async function writeRoutes(
  trx: Database,
  entryId: number,
  routes: RouteActivityRow[],
  start: number,
): Promise<void> {
  for (let offset = 0; offset < routes.length; offset += BATCH) {
    const group = routes.slice(offset, offset + BATCH);
    await trx
      .insertInto("registro_rutas")
      .values(
        group.map((route, index) => ({
          entrada_id: entryId,
          posicion: start + offset + index,
          ruta_id: route.rutaId ?? null,
          inicio: route.inicio ?? null,
          actividad: route.actividad ?? null,
          resultado: route.resultado ?? null,
          nombre: route.nombre ?? null,
          datos: json(route.datos),
        })),
      )
      .execute();
  }
}

/** Inserta la entrada y sus rutas. Si algo falla, se deshace con la transacción. */
export async function record(
  trx: Database,
  accountId: number,
  now: Date,
  event: ActivityEvent,
): Promise<number> {
  const { actor } = event;
  // La IP y el navegador solo van en los accesos, y nunca si actuó la administración o el sistema.
  const keepClient =
    event.tipo === "acceso" && actor.origen !== "administracion" && actor.origen !== "sistema";
  const { insertId } = await trx
    .insertInto("registro")
    .values({
      cuenta_id: accountId,
      fecha: now,
      tipo: event.tipo,
      suceso: event.suceso,
      origen: actor.origen,
      error: Boolean(event.error),
      archivo: event.archivo ?? null,
      datos: json(event.datos),
      ip: keepClient ? (actor.ip ?? null) : null,
      navegador: keepClient ? (actor.navegador ?? null) : null,
    })
    .executeTakeFirstOrThrow();
  const id = Number(insertId);
  await writeRoutes(trx, id, event.rutas ?? [], 0);
  return id;
}

/** Añade rutas a una entrada existente, después de las que ya tiene. */
export async function appendRoutes(
  trx: Database,
  entryId: number,
  routes: RouteActivityRow[],
): Promise<void> {
  if (!routes.length) return;
  const row = await trx
    .selectFrom("registro_rutas")
    .select((eb) => eb.fn.max("posicion").as("last"))
    .where("entrada_id", "=", entryId)
    .executeTakeFirst();
  const start = row?.last === null || row?.last === undefined ? 0 : Number(row.last) + 1;
  await writeRoutes(trx, entryId, routes, start);
}
