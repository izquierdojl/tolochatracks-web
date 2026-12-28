import { sql } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { purgeActivity } from "../../src/activity/list.ts";
import { createPurge } from "../../src/purge.ts";
import { memoryLogger } from "../helpers.ts";
import { DAY } from "./context.ts";
import { type ActivityContext, activityContext } from "./activity.helpers.ts";

let c: ActivityContext;

beforeAll(async () => {
  c = await activityContext();
});
afterAll(() => c.t.close());
beforeEach(() => c.reset());

const WEB = { origen: "web" as const, ip: "127.0.0.1", navegador: "Mozilla/5.0" };
const APP = { origen: "app" as const, ip: "127.0.0.1", navegador: "TolochaTracks" };
// Se usan las cookies renovadas por `reset` para no crear accesos nuevos.

describe("Consultar el registro", () => {
  it("Páginas del registro: 25 y 5 sin repetir ni omitir, del mismo instante", async () => {
    const now = c.t.now();
    const ids: number[] = [];
    for (let i = 0; i < 30; i++) {
      ids.push(await c.add(c.ids.ana, now, { tipo: "acceso", suceso: "entrada", actor: WEB }));
    }

    const first = await c.list();
    expect(first.status).toBe(200);
    expect(first.body.entradas).toHaveLength(25);
    expect(first.body.siguiente).toEqual(expect.any(String));
    const second = await c.list({ cursor: first.body.siguiente });
    expect(second.body.entradas).toHaveLength(5);
    expect(second.body.siguiente).toBeNull();
    const got = [...first.body.entradas, ...second.body.entradas].map((e: { id: number }) => e.id);
    expect(got).toEqual([...ids].reverse());
  });

  it("Combinar filtros: importaciones de la app con errores de un día en la zona de la cuenta", async () => {
    const localDay = new Date("2026-05-01T22:30:00.000Z"); // 2 de mayo, 00:30 en Madrid
    const nextDay = new Date("2026-05-02T22:30:00.000Z"); // 3 de mayo en Madrid
    const within = new Date("2026-05-02T10:00:00.000Z");
    const wanted = await c.add(c.ids.ana, localDay, {
      tipo: "importacion",
      suceso: "importar",
      actor: APP,
      error: true,
      datos: { formato: "gpx" },
    });
    await c.add(c.ids.ana, nextDay, {
      tipo: "importacion",
      suceso: "importar",
      actor: APP,
      error: true,
      datos: { formato: "gpx" },
    });
    await c.add(c.ids.ana, within, {
      tipo: "importacion",
      suceso: "importar",
      actor: WEB,
      error: true,
      datos: { formato: "gpx" },
    });
    await c.add(c.ids.ana, within, {
      tipo: "ruta",
      suceso: "editada",
      actor: APP,
      error: true,
    });
    await c.add(c.ids.ana, within, {
      tipo: "importacion",
      suceso: "importar",
      actor: APP,
      error: false,
      datos: { formato: "gpx" },
    });

    const res = await c.list({
      tipo: "importacion",
      origen: "app",
      errores: "true",
      desde: "2026-05-02",
      hasta: "2026-05-02",
    });

    expect(res.status).toBe(200);
    expect(res.body.entradas.map((e: { id: number }) => e.id)).toEqual([wanted]);
  });

  it("Filtro no válido: tipo desconocido o fecha final anterior, 400 VALIDATION_ERROR", async () => {
    const queries: Record<string, string>[] = [
      { tipo: "inventado" },
      { origen: "inventado" },
      { desde: "2026-05-02", hasta: "2026-05-01" },
    ];
    for (const query of queries) {
      const res = await c.list(query);
      expect(res.status, JSON.stringify(query)).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    }
  });

  it("Entrada con muchas rutas: 100 y 50 en su orden, con una segunda página", async () => {
    const now = c.t.now();
    const routes = Array.from({ length: 150 }, (_, i) => ({
      rutaId: null,
      inicio: now,
      actividad: "correr" as const,
      nombre: `ruta-${String(i).padStart(3, "0")}`,
    }));
    const entry = await c.add(c.ids.ana, now, {
      tipo: "ruta",
      suceso: "papelera_vaciada",
      actor: WEB,
      rutas: routes,
    });

    const first = await c.apiEntryRoutes(entry);
    expect(first.status).toBe(200);
    expect(first.body.rutas).toHaveLength(100);
    expect(first.body.rutas[0].nombre).toBe("ruta-000");
    expect(first.body.rutas[99].nombre).toBe("ruta-099");
    expect(first.body.siguiente).toEqual(expect.any(String));
    const second = await c.apiEntryRoutes(entry, { cursor: first.body.siguiente });
    expect(second.body.rutas).toHaveLength(50);
    expect(second.body.rutas[0].nombre).toBe("ruta-100");
    expect(second.body.rutas[49].nombre).toBe("ruta-149");
    expect(second.body.siguiente).toBeNull();
  });

  it("Detalle de la entrada: una ruta única visible se devuelve en la lista", async () => {
    const id = await c.route({ nombre: "Senda" });
    await c.t.drain();
    const res = await c.list();
    const entry = res.body.entradas.find((e: { tipo: string }) => e.tipo === "importacion");
    expect(entry.numeroRutas).toBe(1);
    expect(entry.ruta).toMatchObject({ id, visible: true, nombre: "Senda" });
  });
});

describe("Conservación del registro", () => {
  it("Antes y después del año: se ve a 365 días menos un segundo y no al cumplirlos", async () => {
    const entry = await c.add(c.ids.ana, c.t.now(), {
      tipo: "acceso",
      suceso: "entrada",
      actor: WEB,
    });
    await c.advance(365 * DAY - 1000);
    expect((await c.list()).body.entradas.map((e: { id: number }) => e.id)).toContain(entry);
    await c.advance(1000);
    expect((await c.list()).body.entradas.map((e: { id: number }) => e.id)).not.toContain(entry);
    // Sigue existiendo hasta que la purga la borra.
    expect((await c.entries()).map((row) => row.id)).toContain(entry);
  });

  it("Borrado de las caducadas: borra solo las caducadas, también de cuentas desactivadas", async () => {
    await c.t.seed({ email: "dora@example.org", active: false });
    const dora = (await c.t.db.selectFrom("cuentas").select("id").where("correo", "=", "dora@example.org").executeTakeFirstOrThrow()).id;
    const expiredAt = new Date(c.t.now().getTime() - 365 * DAY - 1);
    const activeEntry = await c.add(c.ids.ana, c.t.now(), { tipo: "acceso", suceso: "entrada", actor: WEB });
    const oldAna = await c.add(c.ids.ana, expiredAt, { tipo: "acceso", suceso: "entrada", actor: WEB });
    const oldDora = await c.add(dora, expiredAt, { tipo: "acceso", suceso: "entrada", actor: WEB });

    const deleted = await purgeActivity(c.t.db, c.t.now);

    expect(deleted).toBe(2);
    const left = await c.t.db.selectFrom("registro").select("id").execute();
    expect(left.map((r) => r.id)).toEqual([activeEntry]);
    expect(left.map((r) => r.id)).not.toContain(oldAna);
    expect(left.map((r) => r.id)).not.toContain(oldDora);
  });

  it("Fallo al borrar las caducadas: el otro borrado sigue, la aplicación atiende y se reintenta", async () => {
    const id = await c.route();
    await c.trash([id]).expect(204);
    await c.advance(365 * DAY);
    const expired = await c.add(c.ids.ana, new Date(c.t.now().getTime() - 365 * DAY), {
      tipo: "acceso",
      suceso: "entrada",
      actor: WEB,
    });
    const { logger, lines } = memoryLogger();
    const task = createPurge({ db: c.t.db, now: c.t.now, logger });
    await sql`CREATE TRIGGER fallo_registro_purga BEFORE DELETE ON registro FOR EACH ROW
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'entrada-secreta'`.execute(c.t.db);
    try {
      await task.run();
      // La papelera se purgó aunque fallara el registro.
      expect(await c.row(id)).toBeUndefined();
      expect((await c.entries()).map((row) => row.id)).toContain(expired);
      expect(lines.join("\n")).toContain("No se pudo purgar el registro");
      expect(lines.join("\n")).not.toContain("entrada-secreta");
      expect((await c.get("/rutas")).status).toBe(200);
    } finally {
      await sql`DROP TRIGGER fallo_registro_purga`.execute(c.t.db);
    }
    await task.run();
    expect((await c.entries()).map((row) => row.id)).not.toContain(expired);
  });

  it("Fallo al borrar la papelera caducada: el registro se borra igual y se reintenta", async () => {
    const id = await c.route();
    await c.trash([id]).expect(204);
    await c.advance(365 * DAY);
    const expired = await c.add(c.ids.ana, new Date(c.t.now().getTime() - 365 * DAY), {
      tipo: "acceso",
      suceso: "entrada",
      actor: WEB,
    });
    const { logger } = memoryLogger();
    const task = createPurge({ db: c.t.db, now: c.t.now, logger });
    await sql`CREATE TRIGGER fallo_rutas_purga BEFORE DELETE ON rutas FOR EACH ROW
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ruta-secreta'`.execute(c.t.db);
    try {
      await task.run();
      expect(await c.row(id)).toBeDefined();
      expect((await c.entries()).map((row) => row.id)).not.toContain(expired);
      expect((await c.get("/rutas")).status).toBe(200);
    } finally {
      await sql`DROP TRIGGER fallo_rutas_purga`.execute(c.t.db);
    }
    await task.run();
    expect(await c.row(id)).toBeUndefined();
  });

  it("Eliminar la cuenta con registro: se borran todas sus entradas", async () => {
    const carla = await c.t.seed({ email: "carla@example.org" });
    await c.add(carla, c.t.now(), {
      tipo: "ruta",
      suceso: "papelera_vaciada",
      actor: WEB,
      rutas: [{ inicio: c.t.now(), actividad: "correr", nombre: "Ruta" }],
    });
    const res = await c.call("post", `/cuentas/${carla}/eliminar`, c.cookies.admin).send({
      correo: "carla@example.org",
    });

    expect(res.status).toBe(204);
    expect(await c.t.db.selectFrom("registro").selectAll().where("cuenta_id", "=", carla).execute()).toEqual([]);
    expect(
      await c.t.db
        .selectFrom("registro_rutas")
        .innerJoin("registro", "registro.id", "registro_rutas.entrada_id")
        .select("registro_rutas.entrada_id")
        .where("registro.cuenta_id", "=", carla)
        .execute(),
    ).toEqual([]);
  });
});

describe("Vaciar el registro", () => {
  it("Vaciar: queda solo la entrada del vaciado y las rutas y la cuenta no cambian", async () => {
    const route = await c.route();
    await c.t.drain();
    for (const tipo of ["importacion", "ruta", "etiqueta", "acceso", "cuenta", "descarga"] as const) {
      await c.add(c.ids.ana, c.t.now(), {
        tipo,
        suceso: tipo === "acceso" ? "entrada" : "editada",
        actor: WEB,
      });
    }
    const routes = await c.routes();
    const accounts = await c.t.db.selectFrom("cuentas").selectAll().orderBy("id").execute();

    const res = await request(c.t.server)
      .delete("/api/v1/registro")
      .set("Cookie", c.cookies.ana)
      .set("User-Agent", "Mozilla/5.0 (X11; Linux x86_64)")
      .set("X-Forwarded-For", "203.0.113.7");

    expect(res.status).toBe(204);
    const left = await c.entries();
    expect(left).toHaveLength(1);
    expect(left[0]).toMatchObject({
      tipo: "acceso",
      suceso: "registro_vaciado",
      origen: "web",
      ip: "127.0.0.1",
      navegador: "Mozilla/5.0 (X11; Linux x86_64)",
    });
    expect(await c.routes()).toEqual(routes);
    expect(await c.t.db.selectFrom("cuentas").selectAll().orderBy("id").execute()).toEqual(accounts);
    expect(route).toBeGreaterThan(0);
  });

  it("Vaciar dos veces: solo queda la entrada del último vaciado", async () => {
    await c.add(c.ids.ana, c.t.now(), { tipo: "ruta", suceso: "editada", actor: WEB });
    expect((await c.call("delete", "/registro")).status).toBe(204);
    const [first] = await c.entries();
    c.t.advance(1000);
    expect((await c.call("delete", "/registro")).status).toBe(204);
    const left = await c.entries();
    expect(left).toHaveLength(1);
    expect(left[0]).toMatchObject({ suceso: "registro_vaciado", fecha: c.t.now() });
    expect(left[0]!.id).toBeGreaterThan(first!.id);
  });
});

describe("Privacidad del registro", () => {
  it("Registro ajeno: cada cuenta, también administradora, solo ve y vacía lo suyo", async () => {
    const entry = await c.add(c.ids.ana, c.t.now(), {
      tipo: "importacion",
      suceso: "importar",
      actor: WEB,
      rutas: [{ rutaId: null, inicio: c.t.now(), actividad: "correr", nombre: "Ruta ajena" }],
    });
    const missing = await c.apiEntryRoutes(999_999);
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe("NOT_FOUND");

    for (const cookie of [c.cookies.berta, c.cookies.admin]) {
      const list = await c.list({}, cookie);
      expect(list.body.entradas).toEqual([]);
      const foreign = await c.apiEntryRoutes(entry, {}, cookie);
      expect(foreign.status).toBe(404);
      expect(foreign.body).toEqual(missing.body);
      expect((await c.call("delete", "/registro", cookie)).status).toBe(204);
      expect((await c.entries(c.ids.ana)).map((row) => row.id)).toEqual([entry]);
    }
  });
});
