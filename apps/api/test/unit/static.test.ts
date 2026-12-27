import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { testApp } from "../helpers.ts";

// Dentro de una carpeta oculta: la instalación puede estar en cualquier ruta.
const temp = mkdtempSync(join(tmpdir(), "tt-web-"));
const dir = join(temp, ".oculta");
mkdirSync(dir);
writeFileSync(join(dir, "index.html"), "<!doctype html><title>web</title>");
mkdirSync(join(dir, "assets"));
writeFileSync(join(dir, "assets", "app.js"), "// app");
const app = testApp({ staticDir: dir });

afterAll(() => rmSync(temp, { recursive: true, force: true }));

describe("Web servida por la API", () => {
  it.each(["/", "/acerca", "/una/direccion/interna"])(
    "Recargar una página: %s entrega la web",
    async (path) => {
      const res = await request(app).get(path);

      expect(res.status).toBe(200);
      expect(res.text).toContain("<title>web</title>");
    },
  );

  it("sirve sus archivos y responde 404 a los que faltan", async () => {
    expect((await request(app).get("/assets/app.js")).text).toBe("// app");
    expect((await request(app).get("/assets/otro.js")).status).toBe(404);
  });

  it("Operación inexistente: las direcciones de /api no entregan la web", async () => {
    const res = await request(app).get("/api/v1/desconocida");

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });
});
