import request from "supertest";
import { describe, expect, it } from "vitest";
import { openApiPath } from "../../src/openapi.ts";
import type { RouteDefinition } from "../../src/routes/define.ts";
import { memoryLogger, probeRoutes, testApp } from "../helpers.ts";

const app = testApp({ extraRoutes: probeRoutes });

describe("API versionada", () => {
  it("Operación existente: GET /api/v1/health responde en JSON", async () => {
    const res = await request(app).get("/api/v1/health");

    expect(res.status).toBe(200);
    expect(res.type).toBe("application/json");
  });

  it.each(["/api/v1/no-existe", "/api/no-existe", "/api"])(
    "Operación inexistente: %s devuelve 404 NOT_FOUND en JSON",
    async (path) => {
      const res = await request(app).get(path).set("Accept", "text/html");

      expect(res.status).toBe(404);
      expect(res.type).toBe("application/json");
      expect(res.body.error.code).toBe("NOT_FOUND");
    },
  );
});

describe("Formato de error único", () => {
  it("Datos no válidos: 400 VALIDATION_ERROR con los campos afectados", async () => {
    const res = await request(app).post("/api/v1/probe").send({ name: "" });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.details.map((d: { field: string }) => d.field).sort()).toEqual([
      "age",
      "name",
    ]);
    expect(res.body.error.details).toContainEqual({ field: "age", message: "Es obligatorio" });
    expect(res.body.error.details).toContainEqual({
      field: "name",
      message: "No puede estar vacío",
    });
  });

  it("JSON mal formado: 400 INVALID_JSON", async () => {
    const res = await request(app)
      .post("/api/v1/probe")
      .set("Content-Type", "application/json")
      .send('{"name":');

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({ code: "INVALID_JSON", details: [] });
  });

  it("Dirección mal codificada: 400 BAD_REQUEST", async () => {
    const probe: RouteDefinition = {
      method: "get",
      path: "/probe/:id",
      summary: "Prueba de parámetros",
      access: "public",
      responses: {},
      handler: (_input, _req, res) => {
        res.status(204).end();
      },
    };
    const res = await request(testApp({ extraRoutes: [probe] })).get("/api/v1/probe/%ZZ");

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({ code: "BAD_REQUEST", details: [] });
  });

  it("Error inesperado: 500 INTERNAL_ERROR sin trazas, consultas ni configuración", async () => {
    const { logger, lines } = memoryLogger();
    const res = await request(testApp({ extraRoutes: probeRoutes, logger })).get("/api/v1/boom");

    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: { code: "INTERNAL_ERROR", message: "Error interno del servidor", details: [] },
    });
    expect(res.text).not.toMatch(/SELECT|secreto-interno|\bat /);
    expect(lines.join("\n")).toContain("Error inesperado");
  });

  it("los errores conocidos conservan su estado y su código", async () => {
    const res = await request(app).get("/api/v1/conflict");

    expect(res.status).toBe(409);
    expect(res.body.error).toEqual({ code: "CONFLICT", message: "Ya existe", details: [] });
  });
});

describe("Estado del servicio", () => {
  it("Servicio disponible: 200 con estado ok y la versión", async () => {
    const res = await request(testApp()).get("/api/v1/health");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok", version: "9.8.7", database: "up" });
  });

  it("Base de datos caída: 503 degraded en menos de 5 segundos aunque no responda", async () => {
    const hung = testApp({ checkDatabase: () => new Promise<void>(() => {}) });
    const started = Date.now();
    const res = await request(hung).get("/api/v1/health");

    expect(Date.now() - started).toBeLessThan(5000);
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: "degraded", version: "9.8.7", database: "down" });
  }, 10_000);

  it("Base de datos recuperada: vuelve a 200 sin reiniciar", async () => {
    let up = false;
    const recovering = testApp({
      checkDatabase: () => (up ? Promise.resolve() : Promise.reject(new Error("caída"))),
    });

    expect((await request(recovering).get("/api/v1/health")).status).toBe(503);
    up = true;
    expect((await request(recovering).get("/api/v1/health")).status).toBe(200);
  });
});

interface Layer {
  route?: { path: string; methods: Record<string, boolean> };
}

describe("Documentación de la API", () => {
  it("Descripción OpenAPI: documento 3.1 con la versión de la aplicación", async () => {
    const res = await request(app).get("/api/v1/openapi.json");

    expect(res.status).toBe(200);
    expect(res.body.openapi).toMatch(/^3\.1\./);
    expect(res.body.info).toEqual({ title: "API de TolochaTracks", version: "9.8.7" });
    for (const path of Object.values<Record<string, { responses: object }>>(res.body.paths)) {
      for (const operation of Object.values(path)) {
        expect(Object.keys(operation.responses).length).toBeGreaterThan(0);
      }
    }
    // Toda referencia apunta a un esquema definido.
    for (const [, name] of res.text.matchAll(/"\$ref":"#\/components\/schemas\/([^"]+)"/g)) {
      expect(res.body.components.schemas).toHaveProperty(name as string);
    }
    expect(res.body.paths["/api/v1/probe"].post.requestBody).toBeDefined();
  });

  it("Documentación completa: todas las operaciones de /api/v1 están descritas", async () => {
    const real = testApp();
    const { body } = await request(real).get("/api/v1/openapi.json");
    const router = real.locals.apiRouter as unknown as { stack: Layer[] };
    const published = router.stack.flatMap(({ route }) =>
      route ? Object.keys(route.methods).map((m) => `${m} ${openApiPath(route.path)}`) : [],
    );
    const documented = Object.entries<object>(body.paths).flatMap(([path, operations]) =>
      Object.keys(operations).map((m) => `${m} ${path}`),
    );

    expect(published).toContain("get /api/v1/health");
    expect(documented.sort()).toEqual(published.sort());
  });

  it("Página de consulta: HTML navegable sin recursos de otros dominios", async () => {
    const page = await request(app).get("/api/v1/docs");
    const init = await request(app).get("/api/v1/docs/init.js");

    expect(page.status).toBe(200);
    expect(page.type).toBe("text/html");
    expect(page.headers["content-security-policy"]).toContain("default-src 'self'");
    expect(page.text).not.toMatch(/(?:src|href)="(?:https?:)?\/\//);
    expect(init.text).toContain("validatorUrl: null");
    for (const [, asset] of page.text.matchAll(/(?:src|href)="(\/[^"]+)"/g)) {
      expect((await request(app).get(asset as string)).status).toBe(200);
    }
  });
});
