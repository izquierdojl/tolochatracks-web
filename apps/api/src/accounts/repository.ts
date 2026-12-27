import type { Database } from "../db/database.ts";
import { type Account, toAccount } from "./model.ts";

/** Con `lock`, bloquea la fila hasta que termine la transacción. */
export async function findById(db: Database, id: number, lock = false): Promise<Account | undefined> {
  let query = db.selectFrom("cuentas").selectAll().where("id", "=", id);
  if (lock) query = query.forUpdate();
  const row = await query.executeTakeFirst();
  return row && toAccount(row);
}

export async function findByEmail(db: Database, email: string): Promise<Account | undefined> {
  const row = await db
    .selectFrom("cuentas")
    .selectAll()
    .where("correo", "=", email)
    .executeTakeFirst();
  return row && toAccount(row);
}

export async function countAccounts(db: Database): Promise<number> {
  const { total } = await db
    .selectFrom("cuentas")
    .select((eb) => eb.fn.countAll().as("total"))
    .executeTakeFirstOrThrow();
  return Number(total);
}

/** El error del controlador incluye el correo: nunca debe llegar al registro. */
export const isDuplicate = (error: unknown) =>
  (error as { code?: unknown } | null)?.code === "ER_DUP_ENTRY";
