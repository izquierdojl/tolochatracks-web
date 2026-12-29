// Piezas compartidas por los servicios de accesorios.
import { sql } from "kysely";
import { unauthenticated } from "../auth/errors.ts";
import type { Database } from "../db/database.ts";
import { AppError, type ErrorDetail } from "../errors.ts";

export const accessoryNotFound = () => new AppError(404, "NOT_FOUND", "El accesorio no existe");
export const accessoryTypeNotFound = () => new AppError(404, "NOT_FOUND", "El tipo no existe");

/** Día `AAAA-MM-DD` de una columna `date`, sin que `mysql2` la convierta. */
export const dayOf = (column: string) => sql<string>`date_format(${sql.ref(column)}, '%Y-%m-%d')`;

export const validationError = (field: string, message: string) =>
  new AppError(400, "VALIDATION_ERROR", "Los datos enviados no son válidos", [{ field, message }]);

export const invalidFields = (details: ErrorDetail[]) =>
  new AppError(400, "VALIDATION_ERROR", "Los datos enviados no son válidos", details);

export async function timeZoneOf(db: Database, accountId: number): Promise<string> {
  const row = await db
    .selectFrom("cuentas")
    .select("zona_horaria")
    .where("id", "=", accountId)
    .executeTakeFirst();
  if (!row) throw unauthenticated();
  return row.zona_horaria;
}
