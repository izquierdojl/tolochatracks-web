import type { Server } from "node:http";
import { createFirstAdmin } from "./accounts/first-admin.ts";
import { createBackground } from "./activity/background.ts";
import { createApp } from "./app.ts";
import type { Config } from "./config.ts";
import { createDatabase, pingDatabase } from "./db/database.ts";
import { migrateToLatest, type Migrations } from "./db/migrator.ts";
import { waitForDatabase } from "./db/wait.ts";
import type { Logger } from "./logger.ts";
import { createPurge } from "./purge.ts";
import { shutdown } from "./shutdown.ts";
import { VERSION } from "./version.ts";

export interface Running {
  server: Server;
  stop: () => Promise<void>;
}

/**
 * Espera a MariaDB, migra, crea el primer administrador si no hay cuentas y solo
 * entonces atiende peticiones, y empieza a purgar la papelera. Si se cancela con
 * `signal`, libera lo abierto y se rechaza con el motivo de la señal.
 */
export async function start(
  config: Config,
  migrations: Migrations,
  logger: Logger,
  signal?: AbortSignal,
): Promise<Running> {
  const db = createDatabase(config.db);
  try {
    await waitForDatabase({
      host: config.db.host,
      port: config.db.port,
      ping: () => pingDatabase(db),
      logger,
      signal,
    });
    await migrateToLatest(db, migrations, logger, signal);
    signal?.throwIfAborted();
    await createFirstAdmin(db, config.admin, logger);
    signal?.throwIfAborted();

    const now = () => new Date();
    const background = createBackground({ db, logger });
    const app = createApp({
      version: VERSION,
      db,
      now,
      trustedProxies: config.trustedProxies,
      allowInsecureHttp: config.allowInsecureHttp,
      checkDatabase: () => pingDatabase(db),
      logger,
      staticDir: config.staticDir,
      background,
    });
    const server = await new Promise<Server>((resolve, reject) => {
      const listening = app.listen(config.port, config.host, (error) => {
        if (error) reject(error);
        else resolve(listening);
      });
    });
    logger.info(`TolochaTracks ${VERSION} escuchando en el puerto ${config.port}`);
    // Ya atendiendo: una purga larga no retrasa el arranque.
    const purge = createPurge({ db, now, logger });
    purge.start();
    return {
      server,
      stop: () => {
        const purged = purge.stop();
        return shutdown(
          server,
          async () => {
            await purged;
            await background.drain();
            await db.destroy();
          },
          logger,
        );
      },
    };
  } catch (error) {
    await db.destroy();
    throw error;
  }
}
