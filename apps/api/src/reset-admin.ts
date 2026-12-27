import { createLogger } from "./logger.ts";
import { resetAdminCommand } from "./reset-admin-command.ts";

const logger = createLogger({ secrets: [process.env.DB_PASSWORD ?? ""] });

try {
  process.exitCode = await resetAdminCommand(process.argv.slice(2), process.env, logger);
} catch (error) {
  logger.error("No se pudo recuperar el administrador", error);
  process.exitCode = 1;
}
