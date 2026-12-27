import type { Database } from "../db/database.ts";
import { retryDeadlock } from "../db/deadlock.ts";

/**
 * Transacción que bloquea la fila de la cuenta: sus escrituras van de una en una,
 * así que lo comprobado sigue siendo cierto al escribir. `action` puede
 * repetirse entera si hay un interbloqueo.
 */
export function withAccountLock<T>(
  db: Database,
  accountId: number,
  action: (trx: Database) => Promise<T>,
): Promise<T> {
  return retryDeadlock(() =>
    db
      .transaction()
      .setIsolationLevel("read committed")
      .execute(async (trx) => {
        await trx
          .selectFrom("cuentas")
          .select("id")
          .where("id", "=", accountId)
          .forUpdate()
          .execute();
        return action(trx);
      }),
  );
}
