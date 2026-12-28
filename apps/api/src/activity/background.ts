// Entradas que no bloquean ni hacen fallar la operación que las origina.
import type { Database } from "../db/database.ts";
import { retryDeadlock } from "../db/deadlock.ts";
import { withoutData } from "../db/without-data.ts";
import { AppError } from "../errors.ts";
import type { Logger } from "../logger.ts";
import type { ActivityEvent } from "./events.ts";
import { record } from "./record.ts";

export interface ActivityBackground {
  /** No devuelve promesa: escribe en segundo plano. */
  add: (accountId: number, now: Date, event: ActivityEvent) => void;
  /** Espera a que terminen las escrituras pendientes. */
  drain: () => Promise<void>;
}

export function createBackground({
  db,
  logger,
}: {
  db: Database;
  logger: Logger;
}): ActivityBackground {
  const pending = new Set<Promise<void>>();

  function report(error: unknown): void {
    // Solo la acción y el código: nunca los datos de la entrada.
    let safe: unknown = error;
    try {
      withoutData("anotar la actividad")(error);
    } catch (caught) {
      safe = caught;
    }
    const message =
      safe instanceof AppError
        ? `No se pudo anotar la actividad (${safe.code})`
        : safe instanceof Error
          ? safe.message
          : "No se pudo anotar la actividad (interno)";
    logger.error(message);
  }

  function add(accountId: number, now: Date, event: ActivityEvent): void {
    const task = retryDeadlock(() =>
      db.transaction().execute(async (trx) => {
        await record(trx, accountId, now, event);
      }),
    ).catch((error: unknown) => {
      try {
        report(error);
      } catch {
        // Un fallo al informar nunca debe tumbar el proceso.
      }
    });
    pending.add(task);
    void task.finally(() => pending.delete(task));
  }

  async function drain(): Promise<void> {
    while (pending.size) {
      await Promise.all([...pending]);
    }
  }

  return { add, drain };
}
