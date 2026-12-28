import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { MAX_FILE_BYTES } from "../../src/routes/imports.ts";
import { gpxFile, jsonFile, line } from "../fixtures/tracks.ts";
import { type ActivityContext, activityContext } from "./activity.helpers.ts";

let c: ActivityContext;

beforeAll(async () => {
  c = await activityContext();
});
afterAll(() => c.t.close());
beforeEach(() => c.reset());

const APP_UA = "TolochaTracks/0.14.0";
const WEB_UA = "Mozilla/5.0 (X11; Linux x86_64) Firefox/140.0";
const track = (from = 0, type = "running", name?: string) =>
  gpxFile([{ ...(name ? { name } : {}), type, segments: [line(61, 2, 1, from)] }]);

describe("Registro de las importaciones", () => {
  it("Archivo con varios resultados: una sola entrada con error y los tres resultados en orden", async () => {
    await c.results(track(0, "running", "Ya estaba"));
    await c.t.db.deleteFrom("registro").execute();
    const file = gpxFile([
      { name: "Nueva", type: "running", segments: [line(61, 2, 1, 3600)] },
      { name: "Repetida", type: "running", segments: [line()] },
      { name: "Sin fechas", type: "running", segments: [line(61, 2, 1, 7200)], timeless: true },
    ]);

    const res = await c.upload(file).expect(200);
    const entries = await c.entries();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ tipo: "importacion", suceso: "importar", error: 1 });
    const rows = await c.routesOf(entries[0]!.id);
    expect(rows.map((row) => row.resultado)).toEqual(["importada", "repetida", "rechazada"]);
    expect(rows.map((row) => row.nombre)).toEqual(["Nueva", "Repetida", "Sin fechas"]);
    expect(JSON.parse(rows[2]!.datos!)).toMatchObject({ motivo: { codigo: "NO_TIMES" } });
    expect(res.body.resultados.map((r: { estado: string }) => r.estado)).toEqual([
      "importada",
      "repetida",
      "rechazada",
    ]);
  });

  it("Ruta repetida: la app reenvía el archivo y queda otra entrada que no es error", async () => {
    const file = track();
    await c.upload(file, { userAgent: APP_UA }).expect(200);
    await c.upload(file, { userAgent: APP_UA }).expect(200);

    const entries = await c.entries();
    expect(entries).toHaveLength(2);
    const repeated = entries[1]!;
    expect(repeated).toMatchObject({ tipo: "importacion", origen: "app", error: 0 });
    const rows = await c.routesOf(repeated.id);
    expect(rows).toMatchObject([{ resultado: "repetida", nombre: null }]);
  });

  it("Cambios al reemplazar: indica el reemplazo y el cambio de actividad con antes y después", async () => {
    const [first] = await c.results(track(0, "running"));
    const id = first!.ruta!.id;
    await c.t.db.deleteFrom("registro").execute();
    const replacement = track(0, "walking");

    const res = await c.upload(replacement, { replace: id }).expect(200);
    expect(res.body.resultados[0].estado).toBe("reemplazada");
    const entries = await c.entries();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ tipo: "importacion", suceso: "reemplazar", error: 0 });
    const [row] = await c.routesOf(entries[0]!.id);
    expect(row).toMatchObject({ ruta_id: id, resultado: "reemplazada" });
    expect(JSON.parse(row!.datos!)).toMatchObject({
      cambios: [{ campo: "actividad", antes: "correr", despues: "caminar" }],
    });
  });
});

describe("Origen de una entrada", () => {
  it("Importar desde la app y desde la web: la primera origen app y la segunda web", async () => {
    await c.upload(track(0), { userAgent: APP_UA }).expect(200);
    await c.upload(track(3600), { userAgent: WEB_UA }).expect(200);

    const entries = await c.entries();
    expect(entries.map((entry) => entry.origen)).toEqual(["app", "web"]);
  });

  it("Otro programa: sin programa o con uno desconocido funciona y su entrada es otro", async () => {
    const one = await c.upload(track(0), { userAgent: "Programa inventado/1.0" });
    const two = await c.upload(track(3600), { headers: { "User-Agent": "" } });

    expect(one.status).toBe(200);
    expect(two.status).toBe(200);
    expect((await c.entries()).map((entry) => entry.origen)).toEqual(["otro", "otro"]);
  });
});

describe("Nombre del archivo importado", () => {
  it("La cabecera X-Nombre-Archivo se documenta en OpenAPI", async () => {
    const { body } = await request(c.t.server).get("/api/v1/openapi.json");
    expect(body.paths["/api/v1/importaciones"].post.parameters).toContainEqual(
      expect.objectContaining({ name: "X-Nombre-Archivo", in: "header" }),
    );
  });

  it("Nombre con acentos: se guarda y se devuelve el nombre exacto", async () => {
    await c.upload(track(), { fileName: "Peñarroya ⛰️.gpx" }).expect(200);

    const [entry] = await c.entries();
    expect(entry).toMatchObject({ tipo: "importacion", archivo: "Peñarroya ⛰️.gpx" });
    const list = await c.list();
    expect(list.body.entradas[0].archivo).toBe("Peñarroya ⛰️.gpx");
  });

  it("Sin nombre o con uno no válido: se importa y la entrada queda sin nombre de archivo", async () => {
    await c.upload(track(0)).expect(200);
    await c
      .upload(track(3600), { headers: { "X-Nombre-Archivo": "%ZZ" } })
      .expect(200);

    const entries = await c.entries();
    expect(entries).toHaveLength(2);
    expect(entries.map((entry) => entry.archivo)).toEqual([null, null]);
  });

  it("Nombre demasiado largo: se recorta a 255 caracteres", async () => {
    const long = `${"a".repeat(300)}.gpx`;
    await c.upload(track(), { fileName: long }).expect(200);
    const [entry] = await c.entries();
    expect(entry!.archivo).toHaveLength(255);
  });
});

describe("Importaciones fallidas", () => {
  it("Archivo dañado o demasiado grande: 422 y 413 como antes y una entrada de error por cada uno", async () => {
    const damaged = await c.upload(jsonFile().subarray(0, 200));
    expect(damaged.status).toBe(422);
    expect(damaged.body.error.code).toBe("UNREADABLE_FILE");
    const large = await c.upload(Buffer.alloc(MAX_FILE_BYTES + 1, " "));
    expect(large.status).toBe(413);
    expect(large.body.error.code).toBe("PAYLOAD_TOO_LARGE");
    await c.t.drain();

    const entries = await c.entries();
    expect(entries).toHaveLength(2);
    const reasons = entries.map((entry) => {
      expect(entry).toMatchObject({ tipo: "importacion", suceso: "importar", error: 1 });
      return JSON.parse(entry.datos!).motivo;
    });
    expect(reasons.map((m) => m.codigo).sort()).toEqual(["PAYLOAD_TOO_LARGE", "UNREADABLE_FILE"]);
    expect(reasons.every((m) => typeof m.mensaje === "string" && m.mensaje.length > 0)).toBe(true);
  });

  it("Reemplazo que no corresponde: entrada de error con su motivo y sin datos de la ruta ajena", async () => {
    const [target] = await c.results(track(0, "running", "Propia"));
    const [other] = await c.results(track(3600, "running", "Ruta ajena"));
    await c.t.db.deleteFrom("registro").execute();
    const file = track(3600, "running", "Ruta ajena");

    const mismatch = await c.upload(file, { replace: target!.ruta!.id });
    expect(mismatch.status).toBe(409);
    expect(mismatch.body.error.code).toBe("ROUTE_MISMATCH");
    await c.t.drain();

    const bertaRoute = await c.route({ nombre: "Ruta de Berta" }, { cookie: c.cookies.berta });
    await c.t.drain();
    const foreign = await c.upload(track(7200), { replace: bertaRoute });
    expect(foreign.status).toBe(404);
    expect(foreign.body.error.code).toBe("NOT_FOUND");
    await c.t.drain();

    const entries = await c.entries();
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({ tipo: "importacion", suceso: "reemplazar", error: 1 });
    expect(JSON.parse(entries[0]!.datos!)).toMatchObject({ motivo: { codigo: "ROUTE_MISMATCH" } });
    expect(JSON.parse(entries[1]!.datos!)).toMatchObject({ motivo: { codigo: "NOT_FOUND" } });
    for (const entry of entries) {
      const rows = await c.routesOf(entry.id);
      expect(rows).toEqual([]);
      expect(JSON.stringify({ entry, rows })).not.toContain("ajena");
      expect(JSON.stringify({ entry, rows })).not.toContain("Berta");
      expect(JSON.stringify({ entry, rows })).not.toContain(String(other!.ruta!.id));
    }
  });

  it("Importación sin sesión: 401 y no se crea ninguna entrada", async () => {
    const res = await request(c.t.server)
      .post("/api/v1/importaciones")
      .set("Content-Type", "application/octet-stream")
      .send(Buffer.from("no es un archivo"));

    expect(res.status).toBe(401);
    await c.t.drain();
    expect(await c.entries()).toEqual([]);
    expect(await c.t.db.selectFrom("registro").selectAll().execute()).toEqual([]);
  });
});
