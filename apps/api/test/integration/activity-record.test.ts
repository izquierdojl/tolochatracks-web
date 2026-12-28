import { sql } from "kysely";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createBackground } from "../../src/activity/background.ts";
import { record } from "../../src/activity/record.ts";
import { migrations } from "../../src/db/migrations/index.ts";
import { start } from "../../src/start.ts";
import { memoryLogger } from "../helpers.ts";
import { testContext, type TestContext } from "./context.ts";

let t: TestContext;
let ana: number;

beforeEach(async () => {
  t = await testContext();
  ana = await t.seed({ email: "ana@example.org", name: "Ana" });
});
afterEach(() => t.close());

const event = (rutas: { inicio: Date; actividad: "correr" }[] = []) => ({
  tipo: "ruta" as const,
  suceso: "papelera_vaciada",
  actor: { origen: "web" as const, ip: "203.0.113.1", navegador: "Mozilla/5.0" },
  rutas: rutas.map((row) => ({ rutaId: null, inicio: row.inicio, actividad: row.actividad, nombre: null })),
});

describe("Guardar una entrada del registro", () => {
  it("Entrada sin rutas y otra con 1.200: se guardan todas en orden y por grupos", async () => {
    const now = t.now();
    const empty = await t.db.transaction().execute((trx) => record(trx, ana, now, event()));

    expect(await t.db.selectFrom("registro").selectAll().where("id", "=", empty).executeTakeFirstOrThrow())
      .toMatchObject({ cuenta_id: ana, tipo: "ruta", suceso: "papelera_vaciada", origen: "web", error: 0 });
    expect(await t.db.selectFrom("registro_rutas").selectAll().where("entrada_id", "=", empty).execute()).toEqual([]);

    const many = Array.from({ length: 1200 }, () => ({ inicio: now, actividad: "correr" as const }));
    const big = await t.db.transaction().execute((trx) => record(trx, ana, now, event(many)));
    const rows = await t.db
      .selectFrom("registro_rutas")
      .select(["posicion", "actividad"])
      .where("entrada_id", "=", big)
      .orderBy("posicion")
      .execute();

    expect(rows).toHaveLength(1200);
    expect(rows[0]).toMatchObject({ posicion: 0, actividad: "correr" });
    expect(rows[1199]).toMatchObject({ posicion: 1199, actividad: "correr" });
  });

  it("IP y navegador: solo se guardan en los accesos, nunca de administración o sistema", async () => {
    const now = t.now();
    const actor = { origen: "web" as const, ip: "203.0.113.9", navegador: "Mozilla/5.0" };
    const save = (evento: Parameters<typeof record>[3]) =>
      t.db.transaction().execute((trx) => record(trx, ana, now, evento));
    await save({ tipo: "acceso", suceso: "entrada", actor });
    await save({ tipo: "ruta", suceso: "editada", actor });
    await save({ tipo: "cuenta", suceso: "datos", actor });
    await save({ tipo: "importacion", suceso: "importar", actor });
    await save({ tipo: "acceso", suceso: "clave_temporal", actor: { origen: "administracion" } });
    await save({ tipo: "acceso", suceso: "clave_recuperada", actor: { origen: "sistema" } });

    const rows = await t.db.selectFrom("registro").select(["tipo", "suceso", "ip", "navegador"]).orderBy("id").execute();
    expect(rows).toEqual([
      { tipo: "acceso", suceso: "entrada", ip: "203.0.113.9", navegador: "Mozilla/5.0" },
      { tipo: "ruta", suceso: "editada", ip: null, navegador: null },
      { tipo: "cuenta", suceso: "datos", ip: null, navegador: null },
      { tipo: "importacion", suceso: "importar", ip: null, navegador: null },
      { tipo: "acceso", suceso: "clave_temporal", ip: null, navegador: null },
      { tipo: "acceso", suceso: "clave_recuperada", ip: null, navegador: null },
    ]);
  });
});

describe("Entradas en segundo plano", () => {
  it("Un fallo escribe en los registros técnicos solo la acción y el código", async () => {
    await sql`CREATE TRIGGER fallo_registro BEFORE INSERT ON registro FOR EACH ROW
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'dato-secreto-de-la-entrada'`.execute(t.db);
    const { logger, lines } = memoryLogger();
    const background = createBackground({ db: t.db, logger });
    try {
      background.add(ana, t.now(), {
        ...event(),
        datos: { formato: "gpx", motivo: { codigo: "X", mensaje: "texto-confidencial" } },
      });
      await background.drain();
    } finally {
      await sql`DROP TRIGGER fallo_registro`.execute(t.db);
    }

    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("No se pudo anotar la actividad");
    expect(lines[0]).toContain("ER_");
    expect(lines.join("\n")).not.toContain("secreto");
    expect(lines.join("\n")).not.toContain("confidencial");
  });

  it("Parada con entradas pendientes: la aplicación termina de guardarla antes de cerrar", async () => {
    const { logger, lines } = memoryLogger();
    const running = await start({ ...t.temp.config, host: "127.0.0.1" }, migrations, logger);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    let locked!: () => void;
    const holding = new Promise<void>((resolve) => (locked = resolve));
    const lock = t.db.transaction().execute(async (trx) => {
      await trx.selectFrom("cuentas").select("id").where("id", "=", ana).forUpdate().execute();
      locked();
      await gate;
    });
    await holding;
    let done = false;
    let stopped: Promise<void> | undefined;
    try {
      const res = await request(running.server)
        .post("/api/v1/sesion")
        .send({ correo: "ana@example.org", clave: "no-es-la-clave" });
      expect(res.status).toBe(401);
      stopped = running.stop().then(() => void (done = true));
      // Más de lo que tarda una parada sin nada pendiente.
      await new Promise((resolve) => setTimeout(resolve, 2000));
      expect(done).toBe(false);
    } finally {
      release();
      await lock;
      await (stopped ?? running.stop());
    }

    expect(await t.db.selectFrom("registro").select("suceso").execute()).toEqual([
      { suceso: "rechazado" },
    ]);
    expect(lines.join("\n")).not.toContain("No se pudo anotar");
  });
});
