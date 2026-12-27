import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { openApiPath } from "../../src/openapi.ts";
import type { RouteDefinition } from "../../src/routes/define.ts";
import { cookieOf, PASSWORD, setCookie, testContext, type TestContext } from "./context.ts";

let t: TestContext;
const EMAIL = "ana@example.org";
const PUBLIC = [
  "get /health",
  "get /openapi.json",
  "get /docs",
  "get /docs/init.js",
  "post /sesion",
  "get /sesion",
  "delete /sesion",
];

beforeAll(async () => {
  t = await testContext();
  await t.seed({ email: EMAIL, name: "Ana" });
  await t.seed({ email: "temporal@example.org", temporary: true, role: "administrador" });
});
afterAll(() => t.close());
beforeEach(() => t.restart());

const routes = () => t.app.locals.routes as RouteDefinition[];
const privateRoutes = () => routes().filter((route) => route.access !== "public");

/** Llama a una operación con datos que no pasarían la validación. */
function call(route: RouteDefinition, cookie?: string) {
  const path = `/api/v1${route.path.replace(/:\w+/g, "no-es-un-id")}`;
  const pending = request(t.server)[route.method](path);
  if (cookie) pending.set("Cookie", cookie);
  return route.method === "get" ? pending : pending.set("Content-Type", "application/json").send("{");
}

describe("Acceso declarado por operación", () => {
  it("Operación privada sin sesión: 401 antes de validar los datos", async () => {
    expect(privateRoutes()).toHaveLength(16);
    for (const route of privateRoutes()) {
      const res = await call(route);

      expect(res.status, `${route.method} ${route.path}`).toBe(401);
      expect(res.body.error.code).toBe("UNAUTHENTICATED");
    }
  });

  it("Operaciones públicas: no hay ninguna fuera de la lista", async () => {
    const { body } = await request(t.server).get("/api/v1/openapi.json");
    const published = Object.entries<Record<string, { security?: unknown }>>(body.paths).flatMap(
      ([path, operations]) =>
        Object.entries(operations)
          .filter(([, operation]) => !operation.security)
          .map(([method]) => `${method} ${path}`),
    );
    const expected = PUBLIC.map((entry) => {
      const [method, path] = entry.split(" ") as [string, string];
      return `${method} ${openApiPath(path)}`;
    });

    expect(published.sort()).toEqual(expected.sort());
  });

  it("Acceso en la documentación: las privadas piden sesión y las de administración lo dicen", async () => {
    const { body } = await request(t.server).get("/api/v1/openapi.json");

    expect(body.components.securitySchemes.sesion).toMatchObject({ type: "apiKey", in: "cookie" });
    for (const route of privateRoutes()) {
      const operation = body.paths[openApiPath(route.path)][route.method];
      expect(operation.security).toEqual([{ sesion: [] }]);
      expect(operation.description).toContain("Requiere sesión");
      expect(operation.description.includes("administrador")).toBe(route.access === "admin");
    }
    const [id] = body.paths["/api/v1/cuentas/{id}"].patch.parameters;
    expect(id).toMatchObject({ name: "id", in: "path", schema: { type: "integer" } });
  });
});

describe("Contraseña temporal", () => {
  it("Operación antes del cambio: 403 PASSWORD_CHANGE_REQUIRED en todas las demás", async () => {
    const cookie = await t.signIn("temporal@example.org");
    const blocked = privateRoutes().filter((route) => route.access !== "session");
    expect(blocked).toHaveLength(15);

    for (const route of blocked) {
      const res = await call(route, cookie);

      expect(res.status, `${route.method} ${route.path}`).toBe(403);
      expect(res.body.error.code).toBe("PASSWORD_CHANGE_REQUIRED");
    }
    const me = await request(t.server).get("/api/v1/sesion").set("Cookie", cookie);
    expect(me.body.cuenta.cambioPendiente).toBe(true);
    expect(
      (await request(t.server).delete("/api/v1/sesion").set("Cookie", cookie)).status,
    ).toBe(204);
  });
});

describe("Permisos de administración", () => {
  it("Persona sin permisos: 403 FORBIDDEN en la gestión y no cambia nada", async () => {
    const cookie = await t.signIn(EMAIL);
    const before = await t.snapshot();
    const admin = privateRoutes().filter((route) => route.access === "admin");
    expect(admin).toHaveLength(5);

    for (const route of admin) {
      const res = await call(route, cookie);

      expect(res.status, `${route.method} ${route.path}`).toBe(403);
      expect(res.body.error.code).toBe("FORBIDDEN");
    }
    expect(await t.snapshot()).toEqual(before);
  });
});

describe("Respuestas privadas sin caché", () => {
  it("Datos de una cuenta: Cache-Control no-store, también en sesión y errores", async () => {
    const login = await t.login(EMAIL);
    const cookie = cookieOf(login);
    const responses = [
      login,
      await request(t.server).get("/api/v1/sesion").set("Cookie", cookie),
      await request(t.server).patch("/api/v1/cuenta").set("Cookie", cookie).send({}),
      await request(t.server).get("/api/v1/zonas-horarias").set("Cookie", cookie),
      await request(t.server).get("/api/v1/cuentas").set("Cookie", cookie),
      await request(t.server).delete("/api/v1/sesion").set("Cookie", cookie),
    ];

    for (const res of responses) expect(res.headers["cache-control"]).toBe("no-store");
  });
});

describe("Peticiones de otros sitios", () => {
  const rename = (cookie: string) =>
    request(t.server).patch("/api/v1/cuenta").set("Cookie", cookie).send({ nombre: "Otro" });

  it("Origen ajeno: 403 ORIGIN_NOT_ALLOWED y no cambia nada", async () => {
    const cookie = await t.signIn(EMAIL);
    const before = await t.snapshot();

    for (const origin of ["https://otro.example", "null", "http://127.0.0.1:1"]) {
      const res = await rename(cookie).set("Origin", origin);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("ORIGIN_NOT_ALLOWED");
      expect(res.body.error.message).toContain("TRUSTED_PROXIES");
    }
    const logout = await request(t.server)
      .delete("/api/v1/sesion")
      .set("Cookie", cookie)
      .set("Origin", "https://otro.example");
    expect(logout.status).toBe(403);
    expect(await t.snapshot()).toEqual(before);
  });

  it("Origen propio: la petición de la web se atiende", async () => {
    const cookie = await t.signIn(EMAIL);
    const host = `127.0.0.1:${(t.server.address() as { port: number }).port}`;

    expect((await rename(cookie).set("Origin", `http://${host}`)).status).toBe(200);
  });
});

describe("Conexión cifrada", () => {
  const REMOTE = "192.168.1.20:3000";
  const enter = (server = t.server) =>
    request(server).post("/api/v1/sesion").send({ correo: EMAIL, clave: PASSWORD });

  it.each(["127.0.0.1:3000", "localhost:3000", "[::1]:3000", "LOCALHOST"])(
    "HTTP desde el propio equipo (%s): se puede iniciar sesión",
    async (host) => {
      const res = await enter().set("Host", host);

      expect(res.status).toBe(200);
      expect(setCookie(res)).not.toContain("Secure");
    },
  );

  it("HTTP desde otro equipo: 403 HTTPS_REQUIRED sin comprobar la contraseña", async () => {
    for (let i = 0; i < 7; i++) {
      const res = await request(t.server)
        .post("/api/v1/sesion")
        .set("Host", REMOTE)
        .send({ correo: EMAIL, clave: "no-es-la-contraseña" });

      // Sin comprobarla no hay fallos que contar.
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("HTTPS_REQUIRED");
      expect(res.body.error.message).toMatch(/HTTPS.*TRUSTED_PROXIES/);
    }
    expect((await enter()).status).toBe(200);
  });

  it("HTTP desde otro equipo: tampoco se atienden las operaciones privadas", async () => {
    const cookie = await t.signIn(EMAIL);

    const res = await request(t.server)
      .get("/api/v1/zonas-horarias")
      .set("Host", REMOTE)
      .set("Cookie", cookie);

    expect(res.body.error.code).toBe("HTTPS_REQUIRED");
    expect((await request(t.server).get("/api/v1/health").set("Host", REMOTE)).status).toBe(200);
  });

  it("Proxy no declarado: sus cabeceras no cuentan para el cifrado ni para la IP", async () => {
    const forwarded = () =>
      enter().set("Host", REMOTE).set("X-Forwarded-Proto", "https");
    expect((await forwarded()).body.error.code).toBe("HTTPS_REQUIRED");

    const fail = (address: string) =>
      request(t.server)
        .post("/api/v1/sesion")
        .set("X-Forwarded-For", address)
        .send({ correo: EMAIL, clave: "no-es-la-contraseña" });
    for (let i = 0; i < 5; i++) await fail(`203.0.113.${i}`);

    expect((await fail("203.0.113.99")).status).toBe(429);
  });
});

describe("Conexión cifrada con configuración", () => {
  let other: TestContext;

  async function open(options: Parameters<typeof testContext>[0]) {
    other = await testContext(options);
    await other.seed({ email: EMAIL });
    return other;
  }

  const enter = () =>
    request(other.server)
      .post("/api/v1/sesion")
      .set("Host", "192.168.1.20:3000")
      .send({ correo: EMAIL, clave: PASSWORD });

  it("HTTP permitido: con el permiso de la configuración se puede entrar", async () => {
    await open({ allowInsecureHttp: true });
    try {
      expect((await enter()).status).toBe(200);
    } finally {
      await other.close();
    }
  });

  it("Proxy HTTPS de confianza y Atributos de la cookie: HttpOnly, Secure y SameSite=Strict", async () => {
    await open({ trustedProxies: ["loopback"] });
    try {
      const res = await enter()
        .set("X-Forwarded-Proto", "https")
        .set("Origin", "https://192.168.1.20:3000");

      expect(res.status).toBe(200);
      for (const attribute of ["HttpOnly", "Secure", "SameSite=Strict", "Path=/"]) {
        expect(setCookie(res)).toContain(attribute);
      }
    } finally {
      await other.close();
    }
  });
});
