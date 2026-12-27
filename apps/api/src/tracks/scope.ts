// Único punto que empieza una consulta sobre `rutas` para leerlas o editarlas:
// así no se olvida ni la cuenta ni la papelera.
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";

/** Lo que una ruta permanece en la papelera: 30 días de 24 horas. */
export const TRASH_MS = 30 * 24 * 60 * 60 * 1000;

/** El último instante de borrado que ya ha caducado. */
const limit = (now: Date) => new Date(now.getTime() - TRASH_MS);

/** Las del historial. */
export const visibleRoutes = (db: Database, accountId: number) =>
  db
    .selectFrom("rutas")
    .where("rutas.cuenta_id", "=", accountId)
    .where("rutas.eliminada_en", "is", null);

/** Las de la papelera que todavía se pueden recuperar. */
export const trashedRoutes = (db: Database, accountId: number, now: Date) =>
  db
    .selectFrom("rutas")
    .where("rutas.cuenta_id", "=", accountId)
    .where("rutas.eliminada_en", ">", limit(now));

/** Las caducadas, de una cuenta o de todas: solo para eliminarlas. */
export const expiredRoutes = (db: Database, now: Date) =>
  db.selectFrom("rutas").where("rutas.eliminada_en", "<=", limit(now));

export type RouteScope = ReturnType<typeof visibleRoutes>;

export const routeNotFound = () => new AppError(404, "NOT_FOUND", "La ruta no existe");

/** Sin indicar cuál, para no revelar si existe en otra cuenta. */
export const routesUnavailable = () =>
  new AppError(409, "ROUTES_UNAVAILABLE", "Alguna ruta ya no está disponible: no se ha cambiado nada");

/** En un lote, o están todas o no se toca ninguna. Con la cuenta bloqueada. */
export async function requireAll(routes: RouteScope, ids: number[]): Promise<void> {
  const found = await routes.select("rutas.id").where("rutas.id", "in", ids).execute();
  if (found.length !== ids.length) throw routesUnavailable();
}
