// MariaDB resuelve un interbloqueo anulando una de las operaciones, que se puede
// repetir entera sin riesgo.
import { setTimeout as wait } from "node:timers/promises";

const ATTEMPTS = 4;

const isDeadlock = (error: unknown) =>
  (error as { code?: unknown } | null)?.code === "ER_LOCK_DEADLOCK";

/** `action` debe ser una transacción completa o una sola sentencia. */
export async function retryDeadlock<T>(action: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await action();
    } catch (error) {
      if (attempt === ATTEMPTS || !isDeadlock(error)) throw error;
      // Una espera distinta en cada una, para que no vuelvan a coincidir.
      await wait(Math.random() * 20 * attempt);
    }
  }
}
