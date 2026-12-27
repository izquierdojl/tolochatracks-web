import { createHash, randomBytes } from "node:crypto";
import { type Account, toAccount } from "../accounts/model.ts";
import type { Database } from "../db/database.ts";
import { retryDeadlock } from "../db/deadlock.ts";
import { SESSION_MAX_AGE_MS } from "./cookie.ts";

const HOUR = 60 * 60 * 1000;
export const IDLE_MS = 12 * HOUR;
export const KEPT_IDLE_MS = 30 * 24 * HOUR;
/** El uso se anota como mucho una vez por minuto, para no escribir en cada petición. */
const TOUCH_MS = 60 * 1000;

export interface Identity {
  account: Account;
  sessionHash: Buffer;
  keep: boolean;
}

export const hashSessionId = (id: string) => createHash("sha256").update(id).digest();

export function newSessionId() {
  const id = randomBytes(32).toString("base64url");
  return { id, hash: hashSessionId(id) };
}

export function isExpired(
  session: { keep: boolean; createdAt: Date; usedAt: Date },
  now: Date,
): boolean {
  const idle = session.keep ? KEPT_IDLE_MS : IDLE_MS;
  return (
    now.getTime() - session.usedAt.getTime() >= idle ||
    now.getTime() - session.createdAt.getTime() >= SESSION_MAX_AGE_MS
  );
}

/** Devuelve el identificador que viaja en la cookie; solo se guarda su resumen. */
export async function createSession(
  db: Database,
  accountId: number,
  keep: boolean,
  now: Date,
): Promise<string> {
  const { id, hash } = newSessionId();
  await db
    .insertInto("sesiones")
    .values({ id_hash: hash, cuenta_id: accountId, mantener: keep, creada_en: now, usada_en: now })
    .execute();
  return id;
}

/** Sesión válida de una cuenta activa, con su cuenta leída en la misma consulta. */
export async function findSession(
  db: Database,
  id: string,
  now: Date,
): Promise<Identity | undefined> {
  const sessionHash = hashSessionId(id);
  const row = await db
    .selectFrom("sesiones")
    .innerJoin("cuentas", "cuentas.id", "sesiones.cuenta_id")
    .selectAll("cuentas")
    .select(["sesiones.mantener", "sesiones.creada_en as iniciada_en", "sesiones.usada_en"])
    .where("sesiones.id_hash", "=", sessionHash)
    .executeTakeFirst();
  if (!row) return undefined;

  const keep = Boolean(row.mantener);
  const account = toAccount(row);
  if (!account.active) return undefined;
  if (isExpired({ keep, createdAt: row.iniciada_en, usedAt: row.usada_en }, now)) return undefined;

  if (now.getTime() - row.usada_en.getTime() >= TOUCH_MS) {
    await db
      .updateTable("sesiones")
      .set({ usada_en: now })
      .where("id_hash", "=", sessionHash)
      .execute();
  }
  return { account, sessionHash, keep };
}

export async function deleteSession(db: Database, id: string): Promise<void> {
  await db.deleteFrom("sesiones").where("id_hash", "=", hashSessionId(id)).execute();
}

export async function deleteAccountSessions(db: Database, accountId: number): Promise<void> {
  await db.deleteFrom("sesiones").where("cuenta_id", "=", accountId).execute();
}

/**
 * Primero se buscan, sin bloquear nada, y después se borran por su clave. Un único
 * `DELETE` con la condición bloquearía también las sesiones vigentes.
 */
export async function deleteExpiredSessions(db: Database, now: Date): Promise<void> {
  const before = (ms: number) => new Date(now.getTime() - ms);
  const expired = await db
    .selectFrom("sesiones")
    .select("id_hash")
    .where((eb) =>
      eb.or([
        eb("creada_en", "<=", before(SESSION_MAX_AGE_MS)),
        eb.and([eb("mantener", "=", false), eb("usada_en", "<=", before(IDLE_MS))]),
        eb.and([eb("mantener", "=", true), eb("usada_en", "<=", before(KEPT_IDLE_MS))]),
      ]),
    )
    .orderBy("id_hash")
    .execute();
  for (const { id_hash } of expired) {
    await retryDeadlock(() =>
      db.deleteFrom("sesiones").where("id_hash", "=", id_hash).execute(),
    );
  }
}
