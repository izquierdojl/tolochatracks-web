import { ConfigError, loadConfig } from "./config.ts";
import { migrations } from "./db/migrations/index.ts";
import { createLogger } from "./logger.ts";
import { handleSignals } from "./shutdown.ts";
import { start } from "./start.ts";

const logger = createLogger({ secrets: [process.env.DB_PASSWORD ?? ""] });

try {
  const config = loadConfig(process.env);
  const running = await start(config, migrations, logger);
  handleSignals(running.stop, logger);
} catch (error) {
  // Los errores de configuración ya se explican solos; el resto lleva su traza.
  if (error instanceof ConfigError) logger.error(error.message);
  else logger.error("No se pudo arrancar", error);
  process.exitCode = 1;
}
