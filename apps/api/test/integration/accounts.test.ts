import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cookieOf, DAY, PASSWORD, testContext, type TestContext } from "./context.ts";

let t: TestContext;
let adminId: number;
let anaId: number;
let admin: string;
const ADMIN = "jefa@example.org";
const EMAIL = "ana@example.org";

beforeEach(async () => {
  t = await testContext();
  adminId = await t.seed({ email: ADMIN, name: "Zoe", role: "administrador" });
  anaId = await t.seed({ email: EMAIL, name: "Ana" });
  admin = await t.signIn(ADMIN);
});
afterEach(() => t.close());

const as = (cookie: string) => ({
  list: () => request(t.server).get("/api/v1/cuentas").set("Cookie", cookie),
  create: (body: object) => request(t.server).post("/api/v1/cuentas").set("Cookie", cookie).send(body),
  patch: (id: number, body: object) =>
    request(t.server).patch(`/api/v1/cuentas/${id}`).set("Cookie", cookie).send(body),
  temporary: (id: number) =>
    request(t.server).post(`/api/v1/cuentas/${id}/clave-temporal`).set("Cookie", cookie),
  remove: (id: number, correo: string) =>
    request(t.server).post(`/api/v1/cuentas/${id}/eliminar`).set("Cookie", cookie).send({ correo }),
});
const zones = (cookie: string) =>
  request(t.server).get("/api/v1/zonas-horarias").set("Cookie", cookie);
const newAccount = { correo: "carla@example.org", nombre: "Carla" };

describe("Listado de cuentas", () => {
  it("Consultar las cuentas: exactamente los datos previstos, ordenados por nombre", async () => {
    const res = await as(admin).list();

    expect(res.status).toBe(200);
    expect(res.body.cuentas.map((c: { nombre: string }) => c.nombre)).toEqual(["Ana", "Zoe"]);
    expect(res.body.cuentas[0]).toEqual({
      id: anaId,
      correo: EMAIL,
      nombre: "Ana",
      rol: "persona",
      activa: true,
      zonaHoraria: "Europe/Madrid",
      creadaEn: "2026-05-01T08:00:00.000Z",
      ultimoAccesoEn: null,
      cambioPendiente: false,
    });
    expect(res.body.cuentas[1].ultimoAccesoEn).toBe("2026-05-01T08:00:00.000Z");
  });
});

describe("Alta de cuentas", () => {
  it("Cuenta nueva: la temporal sirve para entrar y no vuelve a aparecer", async () => {
    const res = await as(admin).create({ ...newAccount, rol: "persona" });

    expect(res.status).toBe(201);
    const temporary = res.body.claveTemporal as string;
    expect((await t.login(newAccount.correo, temporary)).body.cuenta.cambioPendiente).toBe(true);
    expect((await as(admin).list()).text).not.toContain(temporary);
    expect((await t.account(newAccount.correo))!.clave_caduca_en).toEqual(
      new Date(t.now().getTime() + 7 * DAY),
    );
  });

  it("Valores por defecto: persona, activa y en Europe/Madrid", async () => {
    const res = await as(admin).create(newAccount);

    expect(res.body.cuenta).toMatchObject({
      rol: "persona",
      activa: true,
      zonaHoraria: "Europe/Madrid",
      cambioPendiente: true,
    });
  });

  it.each([
    ["activa", true],
    ["desactivada", false],
  ])("Correo repetido (cuenta %s): 409 EMAIL_IN_USE aunque cambien las mayúsculas", async (_s, active) => {
    await t.db.updateTable("cuentas").set({ activa: active }).where("id", "=", anaId).execute();

    const res = await as(admin).create({ correo: " ANA@example.ORG", nombre: "Otra" });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("EMAIL_IN_USE");
    expect((await t.snapshot()).cuentas).toHaveLength(2);
  });

  it("distingue los correos que solo difieren en acentos", async () => {
    expect((await as(admin).create(newAccount)).status).toBe(201);
    const [id] = [(await t.account(newAccount.correo))!.id];
    await t.db.updateTable("cuentas").set({ correo: "cárla@example.org" }).where("id", "=", id).execute();

    expect((await as(admin).create(newAccount)).status).toBe(201);
  });

  it("Altas simultáneas: solo una se crea y la otra recibe EMAIL_IN_USE", async () => {
    const results = await Promise.all([as(admin).create(newAccount), as(admin).create(newAccount)]);

    expect(results.map((res) => res.status).sort()).toEqual([201, 409]);
    expect(results.find((res) => res.status === 409)!.body.error.code).toBe("EMAIL_IN_USE");
    expect((await t.snapshot()).cuentas).toHaveLength(3);
  });

  it("no hay registro público", async () => {
    const res = await request(t.server).post("/api/v1/cuentas").send(newAccount);

    expect(res.status).toBe(401);
  });
});

describe("Permisos de administración", () => {
  it("Pérdida del rol: la siguiente operación de gestión recibe 403", async () => {
    await as(admin).patch(anaId, { rol: "administrador" });
    const ana = await t.signIn(EMAIL);
    expect((await as(ana).list()).status).toBe(200);

    await as(admin).patch(anaId, { rol: "persona" });

    const res = await as(ana).list();
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("FORBIDDEN");
    expect((await zones(ana)).status).toBe(200);
  });
});

describe("Cambios por el administrador", () => {
  it("Cambiar el correo: entra con el nuevo, no con el anterior, y siguen sus sesiones", async () => {
    const ana = await t.signIn(EMAIL);

    const res = await as(admin).patch(anaId, { correo: "Ana.Nueva@example.org" });

    expect(res.body.cuenta.correo).toBe("ana.nueva@example.org");
    expect((await zones(ana)).status).toBe(200);
    expect((await t.login(EMAIL)).status).toBe(401);
    expect((await t.login("ana.nueva@example.org")).status).toBe(200);
  });

  it("puede cambiar su propio correo", async () => {
    expect((await as(admin).patch(adminId, { correo: "otra@example.org" })).status).toBe(200);
  });

  it("Correo ocupado: 409 EMAIL_IN_USE y no cambia nada", async () => {
    const before = await t.snapshot();

    const res = await as(admin).patch(anaId, { correo: ADMIN, activa: false });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("EMAIL_IN_USE");
    expect(await t.snapshot()).toEqual(before);
  });

  it.each([{ nombre: "Otro" }, { zonaHoraria: "UTC" }])(
    "Datos que no le corresponden: %o recibe 400 y no cambia nada",
    async (body) => {
      const before = await t.snapshot();

      const res = await as(admin).patch(anaId, body);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
      expect(await t.snapshot()).toEqual(before);
    },
  );

  it("Cuenta inexistente: 404 NOT_FOUND en cualquier gestión", async () => {
    for (const res of [
      await as(admin).patch(9999, { activa: false }),
      await as(admin).temporary(9999),
      await as(admin).remove(9999, EMAIL),
    ]) {
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe("NOT_FOUND");
    }
  });
});

describe("Desactivación y reactivación", () => {
  it("Desactivar: la siguiente petición recibe 401 y no puede volver a entrar", async () => {
    const ana = await t.signIn(EMAIL);

    expect((await as(admin).patch(anaId, { activa: false })).body.cuenta.activa).toBe(false);

    expect((await zones(ana)).status).toBe(401);
    expect((await t.login(EMAIL)).body.error.code).toBe("ACCOUNT_DISABLED");
  });

  it("Reactivar: entra con su contraseña de siempre, sin recuperar las sesiones", async () => {
    const before = await t.account(EMAIL);
    const ana = await t.signIn(EMAIL);
    await as(admin).patch(anaId, { activa: false });

    await as(admin).patch(anaId, { activa: true });

    expect((await zones(ana)).status).toBe(401);
    expect((await t.login(EMAIL)).status).toBe(200);
    expect(await t.account(EMAIL)).toMatchObject({
      nombre: before!.nombre,
      clave_hash: before!.clave_hash,
      zona_horaria: before!.zona_horaria,
    });
  });
});

describe("Contraseña temporal por olvido", () => {
  it("Contraseña olvidada: caen la anterior y las sesiones, y hay que elegir otra", async () => {
    const ana = await t.signIn(EMAIL);

    const res = await as(admin).temporary(anaId);

    expect(res.status).toBe(200);
    expect((await zones(ana)).status).toBe(401);
    expect((await t.login(EMAIL, PASSWORD)).status).toBe(401);
    const entered = await t.login(EMAIL, res.body.claveTemporal);
    expect(entered.body.cuenta.cambioPendiente).toBe(true);
    expect((await zones(cookieOf(entered))).body.error.code).toBe("PASSWORD_CHANGE_REQUIRED");
  });
});

describe("Eliminación de cuentas", () => {
  it.each([true, false])(
    "Eliminación confirmada (activa: %s): desaparecen cuenta y sesiones y el correo queda libre",
    async (active) => {
      await t.signIn(EMAIL);
      await t.db.updateTable("cuentas").set({ activa: active }).where("id", "=", anaId).execute();

      const res = await as(admin).remove(anaId, " ANA@Example.org ");

      expect(res.status).toBe(204);
      expect(await t.account(EMAIL)).toBeUndefined();
      expect((await t.snapshot()).sesiones).toEqual([{ cuenta_id: adminId }]);
      expect((await as(admin).create({ correo: EMAIL, nombre: "Ana" })).status).toBe(201);
    },
  );

  it("Confirmación errónea: 400 CONFIRMATION_MISMATCH y no se borra nada", async () => {
    const before = await t.snapshot();

    const res = await as(admin).remove(anaId, ADMIN);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("CONFIRMATION_MISMATCH");
    expect(await t.snapshot()).toEqual(before);
  });
});

describe("Administrador siempre disponible", () => {
  it.each([
    ["desactivarse", () => as(admin).patch(adminId, { activa: false })],
    ["cambiar de rol", () => as(admin).patch(adminId, { rol: "persona" })],
    ["ponerse una temporal", () => as(admin).temporary(adminId)],
    ["eliminarse", () => as(admin).remove(adminId, ADMIN)],
  ])("Acción sobre la cuenta propia (%s): 409 OWN_ACCOUNT y no cambia nada", async (_s, act) => {
    const before = await t.snapshot();

    const res = await act();

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("OWN_ACCOUNT");
    expect(await t.snapshot()).toEqual(before);
  });

  const actions = {
    rol: (cookie: string, id: number) => as(cookie).patch(id, { rol: "persona" }),
    desactivar: (cookie: string, id: number) => as(cookie).patch(id, { activa: false }),
    eliminar: (cookie: string, id: number, email: string) => as(cookie).remove(id, email),
  };

  it.each(Object.keys(actions) as (keyof typeof actions)[])(
    "Acciones cruzadas simultáneas (%s): solo se aplica una y queda un administrador",
    async (kind) => {
      for (let round = 0; round < 8; round++) {
        await t.db.deleteFrom("cuentas").execute();
        const first = await t.seed({ email: "uno@example.org", role: "administrador" });
        const second = await t.seed({ email: "dos@example.org", role: "administrador" });
        const [one, two] = [await t.signIn("uno@example.org"), await t.signIn("dos@example.org")];

        const results = await Promise.all([
          actions[kind](one, second, "dos@example.org"),
          actions[kind](two, first, "uno@example.org"),
        ]);

        const statuses = results.map((res) => res.status);
        expect(statuses.filter((status) => status < 300)).toHaveLength(1);
        // 403 si ya no era administradora; 401 si su sesión cayó antes de comprobarla.
        expect([401, 403]).toContain(statuses.find((status) => status >= 300));
        const left = (await t.snapshot()).cuentas.filter(
          (c) => c.rol === "administrador" && c.activa,
        );
        expect(left).toHaveLength(1);
      }
    },
  );
});
