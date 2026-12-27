import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_TIME_ZONE, TIME_ZONES } from "../../src/accounts/fields.ts";
import { verifyPassword } from "../../src/accounts/password.ts";
import {
  cookieOf,
  DAY,
  MINUTE,
  PASSWORD,
  setCookie,
  testContext,
  type TestContext,
} from "./context.ts";

let t: TestContext;
const EMAIL = "ana@example.org";
const NEW = "carrascas-en-la-umbria";

beforeEach(async () => {
  t = await testContext();
  await t.seed({ email: EMAIL, name: "Ana" });
  await t.seed({ email: "berta@example.org", name: "Berta" });
});
afterEach(() => t.close());

const change = (cookie: string, actual: string, nueva: string) =>
  request(t.server).put("/api/v1/cuenta/clave").set("Cookie", cookie).send({ actual, nueva });
const profile = (cookie: string, body: object) =>
  request(t.server).patch("/api/v1/cuenta").set("Cookie", cookie).send(body);
const zones = (cookie: string) =>
  request(t.server).get("/api/v1/zonas-horarias").set("Cookie", cookie);

describe("Cambio de contraseña", () => {
  it("Cambio correcto: sigue la sesión usada, cae la otra y solo sirve la nueva", async () => {
    const [used, other] = [await t.signIn(EMAIL), await t.signIn(EMAIL)];

    const res = await change(used, PASSWORD, NEW);

    expect(res.status).toBe(204);
    const renewed = cookieOf(res);
    expect(renewed).not.toBe(used);
    expect((await zones(renewed)).status).toBe(200);
    expect((await zones(other)).status).toBe(401);
    expect((await zones(used)).status).toBe(401);
    expect((await t.login(EMAIL, PASSWORD)).status).toBe(401);
    expect((await t.login(EMAIL, NEW)).status).toBe(200);
  });

  it("conserva la opción de mantener la sesión al renovar la cookie", async () => {
    const kept = await t.signIn(EMAIL, PASSWORD, true);

    expect(setCookie(await change(kept, PASSWORD, NEW))).toContain("Max-Age=");
  });

  it("Contraseña actual errónea: 400 CURRENT_PASSWORD_INCORRECT y no cambia", async () => {
    const cookie = await t.signIn(EMAIL);
    const before = await t.account(EMAIL);

    const res = await change(cookie, "no-es-la-actual", NEW);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("CURRENT_PASSWORD_INCORRECT");
    expect(await t.account(EMAIL)).toEqual(before);
  });

  it("Demasiados fallos al cambiarla: 429 tras 5, y vuelve a poderse a los 15 minutos", async () => {
    const cookie = await t.signIn(EMAIL);
    for (let i = 0; i < 5; i++) expect((await change(cookie, "mal", NEW)).status).toBe(400);

    const res = await change(cookie, PASSWORD, NEW);

    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe("TOO_MANY_ATTEMPTS");
    t.advance(15 * MINUTE);
    expect((await change(cookie, PASSWORD, NEW)).status).toBe(204);
  });

  it("Misma contraseña: 400 y se pide una distinta", async () => {
    const res = await change(await t.signIn(EMAIL), PASSWORD, PASSWORD);

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([
      { field: "nueva", message: "Debe ser distinta de la actual" },
    ]);
  });
});

describe("Reglas de la contraseña", () => {
  it("Frase con espacios y acentos: se acepta y sirve para entrar", async () => {
    const phrase = "pinos y romero en otoño 🌲";

    expect((await change(await t.signIn(EMAIL), PASSWORD, phrase)).status).toBe(204);
    expect((await t.login(EMAIL, phrase)).status).toBe(200);
  });

  it.each([
    ["Demasiado corta o larga", "once-letras", "al menos 12"],
    ["Demasiado corta o larga", "a".repeat(129), "como máximo 128"],
    ["Contraseña previsible", "1Q2W3E4R5T6Y", "común"],
    ["Contraseña previsible", "Ana@Example.org", "correo"],
  ])("%s: 400 VALIDATION_ERROR en español (%s)", async (_scenario, password, reason) => {
    const res = await change(await t.signIn(EMAIL), PASSWORD, password);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.details[0].message).toContain(reason);
    expect((await t.login(EMAIL)).status).toBe(200);
  });

  it("Almacenamiento: la misma contraseña se guarda distinta en cada cuenta y no legible", async () => {
    const hashes = [
      (await t.account(EMAIL))!.clave_hash,
      (await t.account("berta@example.org"))!.clave_hash,
    ];

    expect(hashes[0]).not.toBe(hashes[1]);
    for (const hash of hashes) {
      expect(hash).not.toContain(PASSWORD);
      expect(await verifyPassword(PASSWORD, hash)).toBe(true);
    }
  });
});

describe("Contraseña temporal", () => {
  it("Después del cambio: accede con normalidad sin volver a entrar", async () => {
    await t.seed({
      email: "nueva@example.org",
      temporary: true,
      expiresAt: new Date(t.now().getTime() + 7 * DAY),
    });
    const cookie = await t.signIn("nueva@example.org");
    expect((await zones(cookie)).status).toBe(403);

    const res = await change(cookie, PASSWORD, NEW);

    expect((await zones(cookieOf(res))).status).toBe(200);
    expect(await t.account("nueva@example.org")).toMatchObject({
      clave_temporal: 0,
      clave_caduca_en: null,
    });
  });
});

describe("Datos propios", () => {
  it("Cambiar nombre y zona: se conservan al entrar desde otro navegador", async () => {
    const res = await profile(await t.signIn(EMAIL), {
      nombre: "  Ana del Pinar 🌲 ",
      zonaHoraria: "Atlantic/Canary",
    });

    expect(res.status).toBe(200);
    const again = await t.login(EMAIL);
    expect(again.body.cuenta).toMatchObject({
      nombre: "Ana del Pinar 🌲",
      zonaHoraria: "Atlantic/Canary",
    });
  });

  it("admite nombres de 1 a 80 caracteres", async () => {
    const cookie = await t.signIn(EMAIL);

    expect((await profile(cookie, { nombre: "🌲".repeat(80) })).status).toBe(200);
    for (const nombre of ["   ", "a".repeat(81)]) {
      expect((await profile(cookie, { nombre })).body.error.code).toBe("VALIDATION_ERROR");
    }
  });

  it("Zona no válida: 400 VALIDATION_ERROR y no cambia nada", async () => {
    const cookie = await t.signIn(EMAIL);
    const before = await t.account(EMAIL);

    const res = await profile(cookie, { nombre: "Otra", zonaHoraria: "Tolocha/Cumbre" });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(await t.account(EMAIL)).toEqual(before);
  });

  it.each([{ correo: "otro@example.org" }, { rol: "administrador" }, { activa: false }, { id: 2 }])(
    "Datos reservados: %o recibe 400 y no cambia nada",
    async (body) => {
      const cookie = await t.signIn(EMAIL);
      const before = await t.snapshot();

      const res = await profile(cookie, body);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
      expect(await t.snapshot()).toEqual(before);
    },
  );

  it("Cuenta ajena: los cambios propios no tocan a las demás ni permiten indicar otra", async () => {
    const otherCookie = await t.signIn("berta@example.org");
    const other = await t.account("berta@example.org");
    const cookie = await t.signIn(EMAIL);

    await profile(cookie, { nombre: "Nueva", zonaHoraria: "UTC" });
    const extra = await request(t.server)
      .put("/api/v1/cuenta/clave")
      .set("Cookie", cookie)
      .send({ actual: PASSWORD, nueva: NEW, id: other!.id });
    expect(extra.body.error.code).toBe("VALIDATION_ERROR");
    await change(cookie, PASSWORD, NEW);

    expect(await t.account("berta@example.org")).toEqual(other);
    expect((await zones(otherCookie)).status).toBe(200);
  });

  it("Cambiar la vista por defecto: no toca lo demás y se conserva en otro navegador", async () => {
    const cookie = await t.signIn(EMAIL);
    const before = await t.account(EMAIL);
    expect((await t.login(EMAIL)).body.cuenta.vistaRutas).toBe("lista");

    const res = await profile(cookie, { vistaRutas: "tarjetas" });

    expect(res.status).toBe(200);
    expect(res.body.cuenta).toMatchObject({ vistaRutas: "tarjetas", nombre: "Ana" });
    expect((await t.login(EMAIL)).body.cuenta.vistaRutas).toBe("tarjetas");
    expect(await t.account(EMAIL)).toMatchObject({
      nombre: before!.nombre,
      zona_horaria: before!.zona_horaria,
    });
  });

  it.each(["anual", "Tarjetas", "", null])(
    "Vista por defecto no válida (%o): 400 VALIDATION_ERROR y no cambia nada",
    async (vistaRutas) => {
      const cookie = await t.signIn(EMAIL);
      const before = await t.account(EMAIL);

      const res = await profile(cookie, { nombre: "Otra", vistaRutas });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
      expect(await t.account(EMAIL)).toEqual(before);
    },
  );

  it("Gestión sin avatar ni vista: listar, crear y cambiar no incluyen lo personal", async () => {
    await t.seed({ email: "admin@example.org", role: "administrador" });
    await profile(await t.signIn(EMAIL), { vistaRutas: "calendario" });
    const admin = await t.signIn("admin@example.org");
    const keys = [
      "activa",
      "cambioPendiente",
      "correo",
      "creadaEn",
      "id",
      "nombre",
      "rol",
      "ultimoAccesoEn",
      "zonaHoraria",
    ];

    const listed = await request(t.server).get("/api/v1/cuentas").set("Cookie", admin);
    const created = await request(t.server)
      .post("/api/v1/cuentas")
      .set("Cookie", admin)
      .send({ correo: "carla@example.org", nombre: "Carla" });
    const changed = await request(t.server)
      .patch(`/api/v1/cuentas/${created.body.cuenta.id}`)
      .set("Cookie", admin)
      .send({ activa: false });

    for (const account of [...listed.body.cuentas, created.body.cuenta, changed.body.cuenta]) {
      expect(Object.keys(account).sort()).toEqual(keys);
    }
  });

  it("ofrece las zonas de la aplicación, con UTC", async () => {
    const res = await zones(await t.signIn(EMAIL));

    expect(res.body.zonas).toEqual(TIME_ZONES);
    expect(res.body.zonas).toContain("UTC");
    expect(res.body.zonas).toContain(DEFAULT_TIME_ZONE);
  });
});
