import type { Server } from "node:http";
import { createApp } from "./app.ts";
import type { Config } from "./config.ts";
import { createDatabase, pingDatabase } from "./db/database.ts";
import { migrateToLatest, type Migrations } from "./db/migrator.ts";
import { waitForDatabase } from "./db/wait.ts";
import type { Logger } from "./logger.ts";
import { shutdown } from "./shutdown.ts";
import { VERSION } from "./version.ts";

export interface Running {
  server: Server;
  stop: () => Promise<void>;
}

/** Espera a MariaDB, migra y solo entonces atiende peticiones. */
export async function start(
  config: Config,
  migrations: Migrations,
  logger: Logger,
): Promise<Running> {
  const db = createDatabase(config.db);
  try {
    await waitForDatabase({
      host: config.db.host,
      port: config.db.port,
      ping: () => pingDatabase(db),
      logger,
    });
    await migrateToLatest(db, migrations, logger);

    const app = createApp({
      version: VERSION,
      checkDatabase: () => pingDatabase(db),
      logger,
      staticDir: config.staticDir,
    });
    const server = await new Promise<Server>((resolve, reject) => {
      const listening = app.listen(config.port, config.host, (error) => {
        if (error) reject(error);
        else resolve(listening);
      });
    });
    logger.info(`TolochaTracks ${VERSION} escuchando en el puerto ${config.port}`);
    return { server, stop: () => shutdown(server, () => db.destroy(), logger) };
  } catch (error) {
    await db.destroy();
    throw error;
  }
}
