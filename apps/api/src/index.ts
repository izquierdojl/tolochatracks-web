import { ConfigError, loadConfig } from "./config.ts";
import { migrations } from "./db/migrations/index.ts";
import { createLogger } from "./logger.ts";
import { handleSignals } from "./shutdown.ts";
import { start } from "./start.ts";

const logger = createLogger({
  secrets: [process.env.DB_PASSWORD ?? "", process.env.ADMIN_PASSWORD ?? ""],
});
const startup = new AbortController();

try {
  const config = loadConfig(process.env);
  const starting = start(config, migrations, logger, startup.signal);
  // Desde el principio: como proceso 1 del contenedor, sin esto se ignorarían.
  handleSignals(async () => {
    startup.abort();
    const running = await starting.catch(() => undefined);
    await running?.stop();
  }, logger);
  await starting;
} catch (error) {
  if (startup.signal.aborted && error === startup.signal.reason) {
    logger.info("Arranque cancelado");
  } else {
    // Los errores de configuración ya se explican solos; el resto lleva su traza.
    if (error instanceof ConfigError) logger.error(error.message);
    else logger.error("No se pudo arrancar", error);
    process.exitCode = 1;
  }
}
