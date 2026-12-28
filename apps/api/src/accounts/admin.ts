import { ADMIN_ACTOR, type Actor } from "../activity/client.ts";
import { compareFields } from "../activity/changes.ts";
import { record } from "../activity/record.ts";
import { forbidden } from "../auth/errors.ts";
import { deleteAccountSessions } from "../auth/sessions.ts";
import type { Database } from "../db/database.ts";
import type { Role } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { DEFAULT_TIME_ZONE, normalizeEmail } from "./fields.ts";
import { type Account, toAccount } from "./model.ts";
import { hashPassword, temporaryExpiry, temporaryPassword } from "./password.ts";
import { findById, isDuplicate } from "./repository.ts";

const emailInUse = () =>
  new AppError(409, "EMAIL_IN_USE", "Ya hay una cuenta con ese correo", [
    { field: "correo", message: "Ya está en uso" },
  ]);

const ownAccount = () =>
  new AppError(409, "OWN_ACCOUNT", "No puedes hacer esto con tu propia cuenta");

const missing = () => new AppError(404, "NOT_FOUND", "La cuenta no existe");

export async function listAccounts(db: Database): Promise<Account[]> {
  const rows = await db.selectFrom("cuentas").selectAll().orderBy("nombre").orderBy("id").execute();
  return rows.map(toAccount);
}

export async function createAccount(
  db: Database,
  input: { correo: string; nombre: string; rol: Role },
  now: Date,
): Promise<{ account: Account; temporary: string }> {
  const temporary = temporaryPassword();
  const hash = await hashPassword(temporary);
  try {
    const { insertId } = await db
      .insertInto("cuentas")
      .values({
        ...input,
        clave_hash: hash,
        clave_temporal: true,
        clave_caduca_en: temporaryExpiry(now),
        activa: true,
        zona_horaria: DEFAULT_TIME_ZONE,
        creada_en: now,
        ultimo_acceso_en: null,
      })
      .executeTakeFirstOrThrow();
    return { account: (await findById(db, Number(insertId)))!, temporary };
  } catch (error) {
    if (isDuplicate(error)) throw emailInUse();
    throw error;
  }
}

/**
 * Transacción que bloquea los administradores activos, siempre en el mismo
 * orden, y comprueba que quien actúa sigue siéndolo. Como nadie puede quitarse
 * a sí mismo, quien actúa permanece y siempre queda uno.
 */
function asAdmin<T>(db: Database, actorId: number, action: (trx: Database) => Promise<T>) {
  return db
    .transaction()
    .setIsolationLevel("read committed")
    .execute(async (trx) => {
      const admins = await trx
        .selectFrom("cuentas")
        .select("id")
        .where("rol", "=", "administrador")
        .where("activa", "=", true)
        .orderBy("id")
        .forUpdate()
        .execute();
      if (!admins.some((admin) => admin.id === actorId)) throw forbidden();
      return action(trx);
    });
}

async function target(trx: Database, id: number): Promise<Account> {
  const account = await findById(trx, id, true);
  if (!account) throw missing();
  return account;
}

export async function updateAccount(
  db: Database,
  actorId: number,
  id: number,
  changes: { correo?: string | undefined; rol?: Role | undefined; activa?: boolean | undefined },
  requestActor: Actor,
  now: Date,
): Promise<Account> {
  if (id === actorId && (changes.rol !== undefined || changes.activa !== undefined)) {
    throw ownAccount();
  }
  const values = {
    ...(changes.correo === undefined ? {} : { correo: changes.correo }),
    ...(changes.rol === undefined ? {} : { rol: changes.rol }),
    ...(changes.activa === undefined ? {} : { activa: changes.activa }),
  };
  try {
    return await asAdmin(db, actorId, async (trx) => {
      const current = await target(trx, id);
      const cambios = compareFields(
        { correo: current.email, rol: current.role },
        {
          correo: changes.correo ?? current.email,
          rol: changes.rol ?? current.role,
        },
      );
      const activeChange =
        changes.activa !== undefined && changes.activa !== current.active
          ? changes.activa
          : undefined;
      if (Object.keys(values).length) {
        await trx.updateTable("cuentas").set(values).where("id", "=", id).execute();
      }
      if (changes.activa === false) await deleteAccountSessions(trx, id);
      if (cambios.length) {
        // Si una administradora cambia su propio correo, cuenta como cambio suyo.
        const actor = id === actorId ? requestActor : ADMIN_ACTOR;
        await record(trx, id, now, {
          tipo: "cuenta",
          suceso: "datos",
          actor,
          datos: { cambios },
        });
      }
      if (activeChange === false) {
        await record(trx, id, now, {
          tipo: "acceso",
          suceso: "desactivada",
          actor: ADMIN_ACTOR,
        });
      }
      if (activeChange === true) {
        await record(trx, id, now, {
          tipo: "acceso",
          suceso: "reactivada",
          actor: ADMIN_ACTOR,
        });
      }
      return (await findById(trx, id))!;
    });
  } catch (error) {
    if (isDuplicate(error)) throw emailInUse();
    throw error;
  }
}

export async function assignTemporaryPassword(
  db: Database,
  actorId: number,
  id: number,
  now: Date,
): Promise<string> {
  if (id === actorId) throw ownAccount();
  const temporary = temporaryPassword();
  const hash = await hashPassword(temporary);
  await asAdmin(db, actorId, async (trx) => {
    await target(trx, id);
    await trx
      .updateTable("cuentas")
      .set({ clave_hash: hash, clave_temporal: true, clave_caduca_en: temporaryExpiry(now) })
      .where("id", "=", id)
      .execute();
    await deleteAccountSessions(trx, id);
    await record(trx, id, now, {
      tipo: "acceso",
      suceso: "clave_temporal",
      actor: ADMIN_ACTOR,
    });
  });
  return temporary;
}

export async function deleteAccount(
  db: Database,
  actorId: number,
  id: number,
  confirmation: string,
): Promise<void> {
  if (id === actorId) throw ownAccount();
  await asAdmin(db, actorId, async (trx) => {
    const account = await target(trx, id);
    if (normalizeEmail(confirmation) !== account.email) {
      throw new AppError(400, "CONFIRMATION_MISMATCH", "El correo escrito no coincide", [
        { field: "correo", message: "No coincide con el de la cuenta" },
      ]);
    }
    // Las sesiones, las rutas, sus archivos y el registro se borran en cascada.
    await trx.deleteFrom("cuentas").where("id", "=", id).execute();
  });
}
