import { verifyAbsentPassword, verifyPassword } from "../accounts/password.ts";
import { findByEmail, findById } from "../accounts/repository.ts";
import type { Account } from "../accounts/model.ts";
import type { ActivityBackground } from "../activity/background.ts";
import type { Database } from "../db/database.ts";
import { retryDeadlock } from "../db/deadlock.ts";
import { AppError } from "../errors.ts";
import {
  addressKey,
  type AttemptLimiter,
  LIMIT_PER_ACCOUNT,
  LIMIT_PER_ADDRESS,
} from "./attempts.ts";
import { tooManyAttempts } from "./errors.ts";
import { createSession, deleteExpiredSessions } from "./sessions.ts";

export interface LoginServices {
  db: Database;
  limiter: AttemptLimiter;
  now: () => Date;
  background: ActivityBackground;
}

export type RejectionReason = "CLAVE" | "DESACTIVADA" | "CADUCADA";
export type OnRejected = (account: Account, motivo: RejectionReason, wait?: boolean) => void;

const invalidCredentials = () =>
  new AppError(401, "INVALID_CREDENTIALS", "Correo o contraseña incorrectos");

export async function login(
  { db, limiter, now }: LoginServices,
  input: { email: string; password: string; keep: boolean; address: string },
  onRejected?: OnRejected,
): Promise<{ account: Account; sessionId: string }> {
  const address = addressKey(input.address);
  const accountKey = `correo:${address}:${input.email}`;
  const attempt = limiter.reserve([
    { key: accountKey, limit: LIMIT_PER_ACCOUNT },
    { key: `ip:${address}`, limit: LIMIT_PER_ADDRESS },
  ]);
  if (!attempt.allowed) throw tooManyAttempts(attempt.retryAfterSeconds);

  let account: Account | undefined;
  let matches: boolean;
  try {
    account = await findByEmail(db, input.email);
    matches = account
      ? await verifyPassword(input.password, account.passwordHash)
      : await verifyAbsentPassword(input.password);
  } catch (error) {
    // Un fallo del servicio no es un fallo de quien entra.
    attempt.release();
    throw error;
  }
  if (account && !matches) {
    onRejected?.(account, "CLAVE", attempt.reached(accountKey));
  }
  if (!account || !matches) throw invalidCredentials();
  attempt.release();
  attempt.clear(accountKey);

  // Solo se explica el motivo a quien ha demostrado conocer la contraseña.
  if (!account.active) {
    onRejected?.(account, "DESACTIVADA");
    throw new AppError(403, "ACCOUNT_DISABLED", "La cuenta está desactivada");
  }
  const at = now();
  if (account.mustChangePassword && account.passwordExpiresAt && at >= account.passwordExpiresAt) {
    onRejected?.(account, "CADUCADA");
    throw new AppError(
      403,
      "TEMPORARY_PASSWORD_EXPIRED",
      "La contraseña temporal ha caducado. Pide otra a quien administra",
    );
  }

  try {
    await deleteExpiredSessions(db, at);
  } catch {
    // Es solo limpieza, y una sesión caducada nunca vale: se repite en el próximo acceso.
  }
  const { id, passwordHash } = account;
  return retryDeadlock(() =>
    db.transaction().execute(async (trx) => {
      // Con la fila bloqueada: la cuenta pudo cambiar mientras se comprobaba.
      const current = await findById(trx, id, true);
      if (!current?.active || current.passwordHash !== passwordHash) throw invalidCredentials();
      await trx.updateTable("cuentas").set({ ultimo_acceso_en: at }).where("id", "=", id).execute();
      return { account: current, sessionId: await createSession(trx, id, input.keep, at) };
    }),
  );
}
