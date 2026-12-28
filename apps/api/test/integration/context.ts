// Aplicación real sobre una base de datos temporal, con el reloj en la mano.
import type { Server } from "node:http";
import request from "supertest";
import { hashPassword } from "../../src/accounts/password.ts";
import { createBackground } from "../../src/activity/background.ts";
import { type AppOptions, createApp } from "../../src/app.ts";
import { createDatabase } from "../../src/db/database.ts";
import { migrations } from "../../src/db/migrations/index.ts";
import { migrateToLatest } from "../../src/db/migrator.ts";
import type { Role } from "../../src/db/schema.ts";
import { memoryLogger } from "../helpers.ts";
import { temporaryDatabase } from "./helpers.ts";

export const PASSWORD = "sendero-entre-pinos-42";
export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export interface Seed {
  email: string;
  name?: string;
  password?: string;
  role?: Role;
  active?: boolean;
  temporary?: boolean;
  expiresAt?: Date | null;
}

export async function testContext(options: Partial<AppOptions> = {}) {
  const temp = await temporaryDatabase();
  const db = createDatabase(temp.config.db);
  const { logger, lines } = memoryLogger();
  await migrateToLatest(db, migrations, logger);
  const background = createBackground({ db, logger });

  let time = Date.parse("2026-05-01T08:00:00.000Z");
  const now = () => new Date(time);
  const build = () =>
    createApp({
      version: "9.8.7",
      db,
      checkDatabase: () => Promise.resolve(),
      logger,
      now,
      background,
      ...options,
    });
  let app = build();

  /** Una escucha por aplicación, para poder lanzar peticiones simultáneas. */
  const listen = () =>
    new Promise<Server>((resolve) => {
      const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
    });
  let server = await listen();

  async function seed(values: Seed) {
    const { insertId } = await db
      .insertInto("cuentas")
      .values({
        correo: values.email,
        nombre: values.name ?? values.email.split("@")[0]!,
        clave_hash: await hashPassword(values.password ?? PASSWORD),
        clave_temporal: values.temporary ?? false,
        clave_caduca_en: values.expiresAt ?? null,
        rol: values.role ?? "persona",
        activa: values.active ?? true,
        zona_horaria: "Europe/Madrid",
        creada_en: now(),
        ultimo_acceso_en: null,
      })
      .executeTakeFirstOrThrow();
    return Number(insertId);
  }

  const login = (correo: string, clave = PASSWORD, mantener?: boolean) =>
    request(server)
      .post("/api/v1/sesion")
      .send({ correo, clave, ...(mantener === undefined ? {} : { mantener }) });

  /** Inicia sesión y devuelve la cabecera `Cookie` que enviaría el navegador. */
  async function signIn(correo: string, clave = PASSWORD, mantener?: boolean) {
    const res = await login(correo, clave, mantener);
    if (res.status !== 200) throw new Error(`No se pudo entrar: ${res.status} ${res.text}`);
    return cookieOf(res);
  }

  return {
    db,
    temp,
    lines,
    logger,
    now,
    background,
    drain: () => background.drain(),
    seed,
    login,
    signIn,
    get app() {
      return app;
    },
    get server() {
      return server;
    },
    advance: (ms: number) => void (time += ms),
    /** Aplicación nueva: olvida los intentos fallidos, como un reinicio. */
    async restart() {
      await background.drain();
      server.close();
      app = build();
      server = await listen();
    },
    async account(email: string) {
      return db.selectFrom("cuentas").selectAll().where("correo", "=", email).executeTakeFirst();
    },
    async snapshot() {
      return {
        cuentas: await db.selectFrom("cuentas").selectAll().orderBy("id").execute(),
        sesiones: await db.selectFrom("sesiones").select(["cuenta_id"]).orderBy("cuenta_id").execute(),
      };
    },
    async close() {
      await background.drain();
      server.closeAllConnections();
      server.close();
      await db.destroy();
      await temp.drop();
    },
  };
}

export type TestContext = Awaited<ReturnType<typeof testContext>>;

export function setCookie(res: request.Response): string {
  return (res.headers["set-cookie"] as unknown as string[] | undefined)?.[0] ?? "";
}

export const cookieOf = (res: request.Response) => setCookie(res).split(";")[0]!;
