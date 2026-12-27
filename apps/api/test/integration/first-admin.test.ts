import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ConfigError } from "../../src/config.ts";
import { createDatabase, type Database } from "../../src/db/database.ts";
import { migrations } from "../../src/db/migrations/index.ts";
import { resetAdminCommand } from "../../src/reset-admin-command.ts";
import { type Running, start } from "../../src/start.ts";
import { memoryLogger } from "../helpers.ts";
import { DAY, testContext } from "./context.ts";
import { server, type TemporaryDatabase, temporaryDatabase, testAdmin } from "./helpers.ts";

let temp: TemporaryDatabase;
let db: Database;
let running: Running[] = [];

beforeEach(async () => {
  temp = await temporaryDatabase();
  db = createDatabase(temp.config.db);
});
afterEach(async () => {
  await Promise.all(running.map((r) => r.stop()));
  running = [];
  await db.destroy();
  await temp.drop();
});

async function boot(admin = temp.config.admin, logger = memoryLogger().logger) {
  const instance = await start({ ...temp.config, admin }, migrations, logger);
  running.push(instance);
  return instance;
}

const accounts = () => db.selectFrom("cuentas").selectAll().execute();

describe("Primer administrador", () => {
  it("Primer arranque: un único administrador activo en Europe/Madrid que debe cambiarla", async () => {
    const { server: http } = await boot({
      email: " Admin@Example.org ",
      password: testAdmin.password,
    });

    expect(await accounts()).toMatchObject([
      {
        correo: testAdmin.email,
        nombre: "Administrador",
        rol: "administrador",
        activa: 1,
        clave_temporal: 1,
        clave_caduca_en: null,
        zona_horaria: "Europe/Madrid",
      },
    ]);
    const res = await request(http)
      .post("/api/v1/sesion")
      .send({ correo: testAdmin.email, clave: testAdmin.password });
    expect(res.body.cuenta.cambioPendiente).toBe(true);
  });

  it.each([
    ["otros valores", { email: "otra@example.org", password: "encinas-del-barranco" }],
    ["valores no válidos", { email: "no-es-un-correo", password: "corta" }],
    ["sin valores", { email: undefined, password: undefined }],
  ])("Arranques siguientes (%s): arranca sin crear ni modificar cuentas", async (_case, admin) => {
    await boot();
    const before = await accounts();

    await boot(admin);

    expect(await accounts()).toEqual(before);
  });

  it.each([
    ["sin nada", undefined, undefined, ["ADMIN_EMAIL", "ADMIN_PASSWORD"]],
    ["sin correo", undefined, testAdmin.password, ["ADMIN_EMAIL"]],
    ["sin contraseña", testAdmin.email, "", ["ADMIN_PASSWORD"]],
    ["con un correo no válido", "admin", testAdmin.password, ["ADMIN_EMAIL"]],
    ["con una contraseña corta", testAdmin.email, "corta-123", ["ADMIN_PASSWORD"]],
    ["con el correo por contraseña", testAdmin.email, testAdmin.email, ["ADMIN_PASSWORD"]],
  ])(
    "Faltan los valores (%s): termina nombrando las variables, sin su contenido",
    async (_case, email, password, variables) => {
      const failure = await start(
        { ...temp.config, admin: { email, password } },
        migrations,
        memoryLogger().logger,
      ).catch((error: unknown) => error as ConfigError);

      expect(failure).toBeInstanceOf(ConfigError);
      expect((failure as ConfigError).variables).toEqual(variables);
      for (const value of [email, password]) {
        if (value) expect((failure as ConfigError).message).not.toContain(value);
      }
      expect(await accounts()).toEqual([]);
    },
  );

  it("Faltan los valores: el proceso termina con error y nombra las variables", () => {
    const entry = fileURLToPath(new URL("../../src/index.ts", import.meta.url));
    const result = spawnSync(process.execPath, [entry], {
      env: {
        PATH: process.env.PATH,
        DB_HOST: server.host,
        DB_PORT: String(server.port),
        DB_NAME: temp.name,
        DB_USER: server.user,
        DB_PASSWORD: server.password,
        ADMIN_PASSWORD: "corta-123",
      },
      encoding: "utf8",
      timeout: 20_000,
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("ADMIN_EMAIL");
    expect(result.stderr).toContain("ADMIN_PASSWORD");
    expect(result.stdout + result.stderr).not.toContain("corta-123");
  });

  it("Primeros arranques simultáneos: un solo administrador y ambos arrancan", async () => {
    // Sobre una base de datos vacía: también compiten por aplicar las migraciones.
    await Promise.all([boot(), boot(), boot()]);

    expect(await accounts()).toHaveLength(1);
    expect(running).toHaveLength(3);
  });

  it("Temporal del primer administrador: pasados 7 días puede entrar y se le pide cambiarla", async () => {
    const t = await testContext({});
    try {
      const { createFirstAdmin } = await import("../../src/accounts/first-admin.ts");
      await createFirstAdmin(t.db, testAdmin, t.logger, t.now());
      t.advance(400 * DAY);

      const res = await t.login(testAdmin.email, testAdmin.password);

      expect(res.status).toBe(200);
      expect(res.body.cuenta.cambioPendiente).toBe(true);
    } finally {
      await t.close();
    }
  });
});

describe("Recuperación desde el servidor", () => {
  const env = () => ({
    DB_HOST: server.host,
    DB_PORT: String(server.port),
    DB_NAME: temp.name,
    DB_USER: server.user,
    DB_PASSWORD: server.password,
  });

  async function command(...args: string[]) {
    const { logger, lines } = memoryLogger();
    const code = await resetAdminCommand(args, env(), logger);
    return { code, output: lines.join("\n") };
  }

  async function person() {
    await db
      .insertInto("cuentas")
      .values({
        correo: "ana@example.org",
        nombre: "Ana",
        clave_hash: "sin-uso",
        clave_temporal: false,
        clave_caduca_en: null,
        rol: "persona",
        activa: true,
        zona_horaria: "Europe/Madrid",
        creada_en: new Date(),
        ultimo_acceso_en: null,
      })
      .execute();
  }

  it.each([true, false])(
    "Administrador sin acceso (activo: %s): muestra una temporal para entrar y cambiarla",
    async (active) => {
      const { server: http } = await boot();
      const login = (clave: string) =>
        request(http).post("/api/v1/sesion").send({ correo: testAdmin.email, clave });
      const cookie = (await login(testAdmin.password)).headers["set-cookie"]![0]!.split(";")[0]!;
      await db.updateTable("cuentas").set({ activa: active }).execute();

      const { code, output } = await command(" ADMIN@example.org ");

      expect(code).toBe(0);
      const temporary = /Contraseña temporal: (\S+)/.exec(output)![1]!;
      const res = await login(temporary);
      expect(res.body.cuenta.cambioPendiente).toBe(true);
      expect((await login(testAdmin.password)).status).toBe(401);
      expect((await request(http).get("/api/v1/sesion").set("Cookie", cookie)).body.cuenta).toBeNull();
      expect((await accounts())[0]!.clave_caduca_en).not.toBeNull();
    },
  );

  it.each([
    ["falta", []],
    ["no existe", ["nadie@example.org"]],
    ["no es administradora", ["ana@example.org"]],
  ])(
    "Correo que no corresponde (%s): no cambia nada, falla y muestra los administradores",
    async (_case, args) => {
      await boot();
      await person();
      const before = await accounts();

      const { code, output } = await command(...args);

      expect(code).toBe(1);
      expect(output).toContain(testAdmin.email);
      expect(output).not.toContain("ana@example.org");
      expect(await accounts()).toEqual(before);
    },
  );

  it("Correo que no corresponde (pierde el rol mientras se ejecuta): no cambia nada", async () => {
    await boot();
    await person();
    await db.updateTable("cuentas").set({ rol: "administrador" }).execute();
    let output: Promise<{ code: number; output: string }> | undefined;

    // El comando ve a Ana como administradora y espera a que acabe este cambio.
    await db.transaction().execute(async (trx) => {
      await trx
        .updateTable("cuentas")
        .set({ rol: "persona" })
        .where("correo", "=", "ana@example.org")
        .execute();
      output = command("ana@example.org");
      await new Promise((resolve) => setTimeout(resolve, 1000));
    });

    const result = await output!;
    expect(result.code).toBe(1);
    expect(result.output).toContain(testAdmin.email);
    expect(result.output).not.toContain("ana@example.org");
    const ana = (await accounts()).find((account) => account.correo === "ana@example.org");
    expect(ana).toMatchObject({ rol: "persona", clave_hash: "sin-uso", clave_temporal: 0 });
  });
});
