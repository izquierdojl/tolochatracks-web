import { migrations } from "./db/migrations/index.ts";
import { createLogger } from "./logger.ts";
import { revertCommand } from "./revert-command.ts";

const logger = createLogger({ secrets: [process.env.DB_PASSWORD ?? ""] });

try {
  process.exitCode = await revertCommand(process.argv.slice(2), process.env, migrations, logger);
} catch (error) {
  logger.error("No se pudo revertir", error);
  process.exitCode = 1;
}
