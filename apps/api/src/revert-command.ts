import { loadConfig } from "./config.ts";
import { createDatabase } from "./db/database.ts";
import { type Migrations, revertLast } from "./db/migrator.ts";
import type { Logger } from "./logger.ts";

export const CONFIRM_FLAG = "--confirmar";

/** Devuelve el código de salida del comando. */
export async function revertCommand(
  args: string[],
  env: Record<string, string | undefined>,
  migrations: Migrations,
  logger: Logger,
): Promise<number> {
  if (!args.includes(CONFIRM_FLAG)) {
    logger.info(
      "No se ha modificado nada. Revertir una migración puede borrar datos: haz antes una copia " +
        `de seguridad y repite el comando añadiendo ${CONFIRM_FLAG}.`,
    );
    return 1;
  }
  const db = createDatabase(loadConfig(env).db);
  try {
    const name = await revertLast(db, migrations);
    logger.info(name ? `Migración revertida: ${name}` : "No hay migraciones que revertir.");
    return 0;
  } finally {
    await db.destroy();
  }
}
