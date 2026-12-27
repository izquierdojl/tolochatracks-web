import { ConfigError } from "../config.ts";
import type { Database } from "../db/database.ts";
import type { Logger } from "../logger.ts";
import { DEFAULT_TIME_ZONE, emailField } from "./fields.ts";
import { hashPassword } from "./password.ts";
import { passwordProblem } from "./password-rules.ts";
import { countAccounts, isDuplicate } from "./repository.ts";

const NAME = "Administrador";

/** Solo actúa sin cuentas: después, la configuración se ignora aunque sea incorrecta. */
export async function createFirstAdmin(
  db: Database,
  admin: { email: string | undefined; password: string | undefined },
  logger: Logger,
  now = new Date(),
): Promise<void> {
  if ((await countAccounts(db)) > 0) return;

  const email = emailField.safeParse(admin.email);
  const password = admin.password ?? "";
  const invalid = [
    ...(email.success ? [] : ["ADMIN_EMAIL"]),
    ...(passwordProblem(password, { email: email.data ?? "", name: NAME })
      ? ["ADMIN_PASSWORD"]
      : []),
  ];
  if (!email.success || invalid.length) throw new ConfigError(invalid);

  try {
    await db
      .insertInto("cuentas")
      .values({
        correo: email.data,
        nombre: NAME,
        clave_hash: await hashPassword(password),
        clave_temporal: true,
        clave_caduca_en: null,
        rol: "administrador",
        activa: true,
        zona_horaria: DEFAULT_TIME_ZONE,
        creada_en: now,
        ultimo_acceso_en: null,
      })
      .execute();
    logger.info("Creado el primer administrador con los datos de la configuración");
  } catch (error) {
    // Otro proceso lo creó a la vez.
    if (isDuplicate(error) && (await countAccounts(db)) > 0) return;
    throw error;
  }
}
