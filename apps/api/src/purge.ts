// La tarea que elimina las rutas caducadas de la papelera, al arrancar y cada hora.
import type { Database } from "./db/database.ts";
import { withoutData } from "./db/without-data.ts";
import type { Logger } from "./logger.ts";
import { purgeExpired } from "./tracks/trash.ts";

export const PURGE_INTERVAL_MS = 60 * 60 * 1000;

export interface Purge {
  /** Purga ya y después periódicamente. */
  start: () => void;
  /** Una pasada; si hay otra en marcha, es esa. No falla. */
  run: () => Promise<void>;
  /** No empieza nada más y espera a la transacción en curso. */
  stop: () => Promise<void>;
}

export function createPurge({
  db,
  now,
  logger,
}: {
  db: Database;
  now: () => Date;
  logger: Logger;
}): Purge {
  let running: Promise<void> | undefined;
  let timer: NodeJS.Timeout | undefined;
  let stopping = false;

  async function pass() {
    try {
      const { purged, failed, error } = await purgeExpired(db, now, () => stopping);
      if (purged) logger.info(`Papelera: ${purged} rutas caducadas eliminadas`);
      if (failed) report(error, `purgar ${failed} rutas de la papelera`);
    } catch (error) {
      report(error, "purgar la papelera");
    }
  }

  /** Un solo registro por pasada, y sin datos de las rutas. */
  function report(error: unknown, action: string) {
    try {
      withoutData(action)(error);
    } catch (safe) {
      logger.error("Fallo de la purga, se repetirá en la siguiente", safe);
    }
  }

  function run(): Promise<void> {
    if (stopping) return Promise.resolve();
    running ??= pass().finally(() => (running = undefined));
    return running;
  }

  return {
    run,
    start() {
      void run();
      // No impide que el proceso termine.
      timer = setInterval(() => void run(), PURGE_INTERVAL_MS);
      timer.unref();
    },
    async stop() {
      stopping = true;
      clearInterval(timer);
      await running;
    },
  };
}
