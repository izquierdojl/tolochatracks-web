import { SYSTEM_ACTOR } from "../activity/client.ts";
import { record } from "../activity/record.ts";
import { deleteAccountSessions } from "../auth/sessions.ts";
import type { Database } from "../db/database.ts";
import { withoutData } from "../db/without-data.ts";
import { normalizeEmail } from "./fields.ts";
import { hashPassword, temporaryExpiry, temporaryPassword } from "./password.ts";
import { findByEmail, findById } from "./repository.ts";

export type Recovery = { temporary: string } | { administrators: string[] };

/**
 * Asigna una temporal a un administrador y lo reactiva. Si el correo no es de
 * ninguno, no cambia nada y devuelve los que hay.
 */
export async function recoverAdmin(db: Database, email: string, now: Date): Promise<Recovery> {
  const account = await findByEmail(db, normalizeEmail(email));
  if (account?.role !== "administrador") return administrators(db);

  const temporary = temporaryPassword();
  const hash = await hashPassword(temporary);
  const recovered = await db
    .transaction()
    .setIsolationLevel("read committed")
    .execute(async (trx) => {
      // Se vuelve a mirar con bloqueo: el rol puede haber cambiado entretanto.
      const current = await findById(trx, account.id, true);
      if (current?.role !== "administrador") return false;
      await trx
        .updateTable("cuentas")
        .set({
          clave_hash: hash,
          clave_temporal: true,
          clave_caduca_en: temporaryExpiry(now),
          activa: true,
        })
        .where("id", "=", account.id)
        .execute();
      await deleteAccountSessions(trx, account.id);
      await record(trx, account.id, now, {
        tipo: "acceso",
        suceso: "clave_recuperada",
        actor: SYSTEM_ACTOR,
      });
      return true;
    })
    .catch(withoutData("recuperar el administrador"));
  return recovered ? { temporary } : administrators(db);
}

async function administrators(db: Database): Promise<Recovery> {
  const admins = await db
    .selectFrom("cuentas")
    .select("correo")
    .where("rol", "=", "administrador")
    .orderBy("correo")
    .execute();
  return { administrators: admins.map((admin) => admin.correo) };
}
