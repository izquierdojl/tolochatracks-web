import type { AttemptLimiter } from "../auth/attempts.ts";
import { tooManyAttempts, unauthenticated } from "../auth/errors.ts";
import { type Identity, newSessionId } from "../auth/sessions.ts";
import type { Actor } from "../activity/client.ts";
import { compareFields } from "../activity/changes.ts";
import { record } from "../activity/record.ts";
import type { Database } from "../db/database.ts";
import { retryDeadlock } from "../db/deadlock.ts";
import { AppError } from "../errors.ts";
import type { RouteView } from "../db/schema.ts";
import { withAccountLock } from "../tracks/lock.ts";
import type { Account } from "./model.ts";
import { hashPassword, normalizePassword, verifyPassword } from "./password.ts";
import { passwordProblem } from "./password-rules.ts";
import { findById } from "./repository.ts";

const CURRENT_LIMIT = 5;

const wrongCurrent = () =>
  new AppError(400, "CURRENT_PASSWORD_INCORRECT", "La contraseña actual no es correcta", [
    { field: "actual", message: "No es correcta" },
  ]);

const rejected = (message: string) =>
  new AppError(400, "VALIDATION_ERROR", "La contraseña nueva no es válida", [
    { field: "nueva", message },
  ]);

/**
 * Cambia la contraseña, cierra las demás sesiones y sustituye el identificador
 * de la que se usa, que devuelve.
 */
export async function changePassword(
  { db, limiter }: { db: Database; limiter: AttemptLimiter },
  { account, sessionHash }: Identity,
  passwords: { current: string; next: string },
  actor: Actor,
  now: Date,
): Promise<string> {
  const key = `clave:${account.id}`;
  const attempt = limiter.reserve([{ key, limit: CURRENT_LIMIT }]);
  if (!attempt.allowed) throw tooManyAttempts(attempt.retryAfterSeconds);
  if (!(await verifyPassword(passwords.current, account.passwordHash))) throw wrongCurrent();
  attempt.clear(key);

  if (normalizePassword(passwords.next) === normalizePassword(passwords.current)) {
    throw rejected("Debe ser distinta de la actual");
  }
  const problem = passwordProblem(passwords.next, account);
  if (problem) throw rejected(problem);

  const hash = await hashPassword(passwords.next);
  const session = newSessionId();
  await retryDeadlock(() =>
    db.transaction().execute(async (trx) => {
      const current = await findById(trx, account.id, true);
      if (current?.passwordHash !== account.passwordHash) throw wrongCurrent();
      await trx
        .updateTable("cuentas")
        .set({ clave_hash: hash, clave_temporal: false, clave_caduca_en: null })
        .where("id", "=", account.id)
        .execute();
      await trx
        .deleteFrom("sesiones")
        .where("cuenta_id", "=", account.id)
        .where("id_hash", "!=", sessionHash)
        .execute();
      const kept = await trx
        .updateTable("sesiones")
        .set({ id_hash: session.hash })
        .where("id_hash", "=", sessionHash)
        .executeTakeFirst();
      if (!kept.numUpdatedRows) throw unauthenticated();
      await record(trx, account.id, now, {
        tipo: "acceso",
        suceso: "clave_cambiada",
        actor,
      });
    }),
  );
  return session.id;
}

export async function updateProfile(
  db: Database,
  account: Account,
  changes: {
    nombre?: string | undefined;
    zonaHoraria?: string | undefined;
    vistaRutas?: RouteView | undefined;
  },
  actor: Actor,
  now: Date,
): Promise<Account> {
  const values = {
    ...(changes.nombre === undefined ? {} : { nombre: changes.nombre }),
    ...(changes.zonaHoraria === undefined ? {} : { zona_horaria: changes.zonaHoraria }),
    ...(changes.vistaRutas === undefined ? {} : { vista_rutas: changes.vistaRutas }),
  };
  return withAccountLock(db, account.id, async (trx) => {
    const current = await findById(trx, account.id, true);
    if (!current) throw unauthenticated();
    const before = {
      nombre: current.name,
      zonaHoraria: current.timeZone,
      vistaRutas: current.routeView,
    };
    const after = {
      nombre: changes.nombre ?? current.name,
      zonaHoraria: changes.zonaHoraria ?? current.timeZone,
      vistaRutas: changes.vistaRutas ?? current.routeView,
    };
    const cambios = compareFields(before, after);
    if (Object.keys(values).length) {
      await trx.updateTable("cuentas").set(values).where("id", "=", account.id).execute();
    }
    if (cambios.length) {
      await record(trx, account.id, now, {
        tipo: "cuenta",
        suceso: "datos",
        actor,
        datos: { cambios },
      });
    }
    const updated = await findById(trx, account.id);
    if (!updated) throw unauthenticated();
    return updated;
  });
}
