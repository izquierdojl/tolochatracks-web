import { recoverAdmin } from "./accounts/recovery.ts";
import { loadConfig } from "./config.ts";
import { createDatabase } from "./db/database.ts";
import type { Logger } from "./logger.ts";

/**
 * Devuelve el código de salida del comando. `output` es la salida de quien lo
 * ejecuta, que no forma parte de los registros del contenedor.
 */
export async function resetAdminCommand(
  args: string[],
  env: Record<string, string | undefined>,
  output: Logger,
): Promise<number> {
  const db = createDatabase(loadConfig(env).db);
  try {
    const result = await recoverAdmin(db, args[0] ?? "", new Date());
    if ("temporary" in result) {
      output.info(`Contraseña temporal: ${result.temporary}`);
      output.info("Sirve durante 7 días y habrá que cambiarla al entrar.");
      return 0;
    }
    output.info("No se ha modificado nada: indica el correo de un administrador.");
    output.info(
      result.administrators.length
        ? `Administradores:\n${result.administrators.map((email) => `  ${email}`).join("\n")}`
        : "No hay ninguno.",
    );
    return 1;
  } finally {
    await db.destroy();
  }
}
