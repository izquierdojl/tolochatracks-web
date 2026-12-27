import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  cookieOf,
  DAY,
  HOUR,
  MINUTE,
  PASSWORD,
  setCookie,
  testContext,
  type TestContext,
} from "./context.ts";

let t: TestContext;
const EMAIL = "ana@example.org";

beforeEach(async () => {
  t = await testContext();
  await t.seed({ email: EMAIL, name: "Ana" });
});
afterEach(() => t.close());

const me = (cookie: string) => request(t.server).get("/api/v1/sesion").set("Cookie", cookie);
const privateRequest = (cookie: string) =>
  request(t.server).get("/api/v1/zonas-horarias").set("Cookie", cookie);
const logout = (cookie: string) => request(t.server).delete("/api/v1/sesion").set("Cookie", cookie);

describe("Inicio de sesión", () => {
  it("Entrada correcta: sin distinguir mayúsculas y con los datos propios, sin la contraseña", async () => {
    const res = await t.login("  ANA@Example.ORG ");

    expect(res.status).toBe(200);
    expect(res.body.cuenta).toEqual({
      id: expect.any(Number),
      correo: EMAIL,
      nombre: "Ana",
      rol: "persona",
      zonaHoraria: "Europe/Madrid",
      cambioPendiente: false,
      vistaRutas: "lista",
      avatarEn: null,
    });
    expect((await me(cookieOf(res))).body.cuenta.correo).toBe(EMAIL);
    expect((await t.account(EMAIL))?.ultimo_acceso_en).toEqual(t.now());
  });

  it("Datos incorrectos: la misma respuesta si la cuenta existe o no", async () => {
    const wrong = await t.login(EMAIL, "no-es-la-contraseña");
    const unknown = await t.login("nadie@example.org", PASSWORD);

    for (const res of [wrong, unknown]) {
      expect(res.status).toBe(401);
      expect(res.body.error).toEqual({
        code: "INVALID_CREDENTIALS",
        message: "Correo o contraseña incorrectos",
        details: [],
      });
      expect(setCookie(res)).toBe("");
    }
  });

  it("Cuenta desactivada: con la contraseña correcta, 403 ACCOUNT_DISABLED", async () => {
    await t.seed({ email: "baja@example.org", active: false });

    const res = await t.login("baja@example.org");

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("ACCOUNT_DISABLED");
    expect(setCookie(res)).toBe("");
    expect((await t.snapshot()).sesiones).toEqual([]);
  });

  it("Cuenta desactivada con contraseña errónea: igual que con datos incorrectos", async () => {
    await t.seed({ email: "baja@example.org", active: false });

    const disabled = await t.login("baja@example.org", "no-es-la-contraseña");
    const unknown = await t.login("nadie@example.org", "no-es-la-contraseña");

    expect(disabled.status).toBe(unknown.status);
    expect(disabled.body).toEqual(unknown.body);
  });
});

describe("Límite de intentos fallidos", () => {
  const fail = (email = EMAIL) => t.login(email, "no-es-la-contraseña");

  it("Demasiados fallos con un correo: 429 con el tiempo que falta aunque la contraseña sea correcta", async () => {
    for (let i = 0; i < 5; i++) expect((await fail()).status).toBe(401);
    t.advance(5 * MINUTE);

    const res = await t.login(EMAIL);

    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe("TOO_MANY_ATTEMPTS");
    expect(res.body.error.message).toContain("10 minutos");
    expect(res.headers["retry-after"]).toBe("600");
    expect(setCookie(res)).toBe("");
  });

  it("Fin de la espera: a los 15 minutos se entra", async () => {
    for (let i = 0; i < 5; i++) await fail();
    t.advance(14 * MINUTE);
    expect((await fail()).status).toBe(429);
    t.advance(MINUTE);

    expect((await t.login(EMAIL)).status).toBe(200);
  });

  it("Intentos simultáneos: de 20 a la vez, 5 reciben 401 y los demás 429", async () => {
    const results = await Promise.all(Array.from({ length: 20 }, () => fail()));

    const statuses = results.map((res) => res.status).sort();
    expect(statuses).toEqual([...Array(5).fill(401), ...Array(15).fill(429)]);
  });

  it("Demasiados fallos desde una IP: con cuentas que no existen se aplica igual", async () => {
    for (let i = 0; i < 30; i++) expect((await fail(`nadie${i}@example.org`)).status).toBe(401);

    expect((await t.login(EMAIL)).status).toBe(429);
  });
});

describe("Duración de la sesión", () => {
  it("Sesión normal sin uso: a las 12 horas, 401 UNAUTHENTICATED", async () => {
    const cookie = await t.signIn(EMAIL);
    t.advance(12 * HOUR);

    const res = await privateRequest(cookie);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("Sesión normal en uso: usándola cada 11 horas sigue pasadas 24", async () => {
    const cookie = await t.signIn(EMAIL);
    for (let i = 0; i < 3; i++) {
      t.advance(11 * HOUR);
      expect((await privateRequest(cookie)).status).toBe(200);
    }
  });

  it("Sesión mantenida: vale tras 29 días y caduca tras 30 sin uso", async () => {
    const cookie = await t.signIn(EMAIL, PASSWORD, true);
    t.advance(29 * DAY);
    expect((await privateRequest(cookie)).status).toBe(200);
    t.advance(30 * DAY);

    expect((await privateRequest(cookie)).status).toBe(401);
  });

  it("Máximo de 90 días: caduca aunque se use a diario", async () => {
    const cookie = await t.signIn(EMAIL, PASSWORD, true);
    for (let day = 1; day < 90; day++) {
      t.advance(DAY);
      expect((await privateRequest(cookie)).status).toBe(200);
    }
    t.advance(DAY);

    expect((await privateRequest(cookie)).status).toBe(401);
  });

  it("Cierre del navegador: la cookie solo lleva caducidad al mantener la sesión", async () => {
    const short = setCookie(await t.login(EMAIL));
    const kept = setCookie(await t.login(EMAIL, PASSWORD, true));

    expect(short).not.toMatch(/Expires|Max-Age/i);
    expect(kept).toContain(`Max-Age=${90 * 24 * 60 * 60}`);
  });

  it("anota el uso como mucho una vez por minuto", async () => {
    const cookie = await t.signIn(EMAIL);
    const used = async () =>
      (await t.db.selectFrom("sesiones").select("usada_en").executeTakeFirstOrThrow()).usada_en;
    const first = await used();

    t.advance(MINUTE - 1);
    await privateRequest(cookie);
    expect(await used()).toEqual(first);
    t.advance(1);
    await privateRequest(cookie);
    expect(await used()).toEqual(t.now());
  });

  it("borra las sesiones caducadas al iniciar otra", async () => {
    await t.signIn(EMAIL);
    await t.signIn(EMAIL, PASSWORD, true);
    t.advance(13 * HOUR);
    await t.signIn(EMAIL);

    expect((await t.snapshot()).sesiones).toHaveLength(2);
  });
});

describe("Sesiones simultáneas y cierre", () => {
  it("Dos navegadores: al cerrar en uno, el otro sigue dentro", async () => {
    const [first, second] = [await t.signIn(EMAIL), await t.signIn(EMAIL)];

    const res = await logout(first);

    expect(res.status).toBe(204);
    expect(setCookie(res)).toContain("tolochatracks_sesion=;");
    expect((await privateRequest(second)).status).toBe(200);
  });

  it("Cookie antigua: la de una sesión cerrada recibe 401", async () => {
    const cookie = await t.signIn(EMAIL);
    await logout(cookie);

    const res = await privateRequest(cookie);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHENTICATED");
    expect((await me(cookie)).body).toEqual({ cuenta: null });
  });

  it("Cerrar sin sesión: termina correctamente aunque hubiera caducado", async () => {
    const cookie = await t.signIn(EMAIL);
    t.advance(13 * HOUR);

    expect((await logout(cookie)).status).toBe(204);
    expect((await request(t.server).delete("/api/v1/sesion")).status).toBe(204);
  });
});

describe("Protección de la sesión", () => {
  it("Identificador en la base de datos: ningún valor guardado sirve de cookie", async () => {
    const cookie = await t.signIn(EMAIL);
    const [row] = await t.db.selectFrom("sesiones").selectAll().execute();

    expect((await me(cookie)).body.cuenta).not.toBeNull();
    for (const encoding of ["base64url", "base64", "hex"] as const) {
      const forged = `tolochatracks_sesion=${row!.id_hash.toString(encoding)}`;
      expect((await me(forged)).body.cuenta).toBeNull();
    }
    expect(Object.values(row!).map(String)).not.toContain(cookie.split("=")[1]);
  });
});

describe("Contraseña temporal", () => {
  it("Temporal caducada: pasados 7 días, 403 TEMPORARY_PASSWORD_EXPIRED", async () => {
    await t.seed({
      email: "nueva@example.org",
      temporary: true,
      expiresAt: new Date(t.now().getTime() + 7 * DAY),
    });
    t.advance(7 * DAY);

    const res = await t.login("nueva@example.org");

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("TEMPORARY_PASSWORD_EXPIRED");
    expect(res.body.error.message).toContain("Pide otra");
  });

  it("acertar una temporal caducada no cuenta como fallo", async () => {
    await t.seed({ email: "nueva@example.org", temporary: true, expiresAt: t.now() });

    for (let i = 0; i < 6; i++) expect((await t.login("nueva@example.org")).status).toBe(403);
  });
});
