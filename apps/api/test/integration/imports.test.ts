import { randomBytes } from "node:crypto";
import { request as httpRequest } from "node:http";
import { sql } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { loadFile, pack, saveFile } from "../../src/imports/files.ts";
import { MAX_FILE_BYTES } from "../../src/routes/imports.ts";
import { decodeTrace } from "../../src/tracks/trace.ts";
import {
  type FakePoint,
  gpx,
  gpxFile,
  instant,
  jsonFile,
  line,
} from "../fixtures/tracks.ts";
import { ANA, type ImportContext, importContext } from "./imports.helpers.ts";

let c: ImportContext;

beforeAll(async () => {
  c = await importContext();
});
afterAll(() => c.t.close());
beforeEach(() => c.clear());

const track = (points = line(), type = "running") => gpxFile([{ type, segments: [points] }]);
const appGpx = (points = line()) =>
  gpxFile([{ name: "Correr · 1 may 2026", type: "running", segments: [points] }], {
    creator: "TolochaTracks",
  });
const original = async (accountId: number, id: number) => {
  const route = (await c.routes()).find((row) => row.id === id)!;
  return loadFile(c.t.db, accountId, route.original_id);
};
const points = async (id: number) => {
  const route = (await c.routes()).find((row) => row.id === id)!;
  return decodeTrace(await loadFile(c.t.db, route.cuenta_id, route.trazado_id)).points;
};
const count = async (table: "rutas" | "archivos" | "archivos_partes") =>
  Number(
    (
      await c.t.db
        .selectFrom(table)
        .select((eb) => eb.fn.countAll().as("total"))
        .executeTakeFirstOrThrow()
    ).total,
  );
const empty = async () => {
  expect([await count("rutas"), await count("archivos"), await count("archivos_partes")]).toEqual([
    0, 0, 0,
  ]);
};
/** Cambia solo el primer o el último punto. */
const moved = (which: "first" | "last", at: number, north = 0): FakePoint[] => {
  const list = line();
  const index = which === "first" ? 0 : list.length - 1;
  list[index] = { ...list[index]!, at: list[index]!.at + at, north: list[index]!.north + north };
  return list;
};

describe("Importar un archivo", () => {
  it("JSON de la app: la ruta queda guardada y la respuesta la da por importada", async () => {
    const res = await c.upload(jsonFile());

    expect(res.status).toBe(200);
    const [route] = await c.routes();
    expect(res.body).toEqual({
      formato: "json",
      resultados: [
        {
          indice: 0,
          nombre: null,
          estado: "importada",
          ruta: {
            id: route!.id,
            inicio: instant(0),
            actividad: "correr",
            distanciaMetros: route!.distancia,
            tiempoActivoSegundos: 60,
          },
          reemplazable: false,
          motivo: null,
          avisos: [],
        },
      ],
    });
    expect(route).toMatchObject({ cuenta_id: c.ids.ana, origen: "json", app_id: "ficticia-1" });
    expect(route!.distancia).toBeGreaterThan(100);
  });

  it("GPX de la app: se guarda con la actividad que indica el archivo y sin nombre", async () => {
    const [result] = await c.results(appGpx());

    expect(result).toMatchObject({ estado: "importada", ruta: { actividad: "correr" } });
    expect(await c.routes()).toMatchObject([
      { origen: "gpx", actividad: "correr", nombre: null, app_id: null },
    ]);
  });

  it("Formato por contenido: un GPX declarado como otro tipo se importa como GPX", async () => {
    const res = await request(c.t.server)
      .post("/api/v1/importaciones")
      .set("Cookie", c.cookies.ana)
      .set("Content-Type", "application/json")
      .send(gpx());

    expect(res.status).toBe(200);
    expect(res.body.formato).toBe("gpx");
    expect(res.body.resultados[0].estado).toBe("importada");
  });

  it("Varios tracks: uno válido y otro sin fechas, en el orden del archivo", async () => {
    const valid = gpx([{ name: "Primero", segments: [line()] }]);
    const timeless = gpx([{ name: "Segundo", segments: [line()], timeless: true }]);
    const file = valid.replace("</gpx>", timeless.slice(timeless.indexOf("<trk>")));

    const results = await c.results(Buffer.from(file));

    expect(results).toMatchObject([
      { indice: 0, nombre: "Primero", estado: "importada", motivo: null },
      {
        indice: 1,
        nombre: "Segundo",
        estado: "rechazada",
        ruta: null,
        motivo: { codigo: "NO_TIMES" },
      },
    ]);
    expect(await count("rutas")).toBe(1);
  });
});

describe("Archivos no legibles", () => {
  it("Demasiado grande: 413 PAYLOAD_TOO_LARGE con más de 25 MB", async () => {
    const res = await c.upload(Buffer.alloc(MAX_FILE_BYTES + 1, " "));

    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe("PAYLOAD_TOO_LARGE");
    // Justo en el límite se lee: falla por su contenido, no por su tamaño.
    expect((await c.upload(Buffer.alloc(MAX_FILE_BYTES, " "))).status).toBe(422);
    await empty();
  });

  it.each([
    ["Formato no admitido", Buffer.from("lat;lon"), "UNSUPPORTED_FILE"],
    ["Formato no admitido", Buffer.alloc(0), "UNSUPPORTED_FILE"],
    ["Archivo dañado", jsonFile().subarray(0, 200), "UNREADABLE_FILE"],
    ["Archivo dañado", gpxFile().subarray(0, 200), "UNREADABLE_FILE"],
    [
      "Entidades en el XML",
      Buffer.from('<!DOCTYPE gpx [<!ENTITY a "b">]><gpx><trk><name>&a;</name></trk></gpx>'),
      "UNREADABLE_FILE",
    ],
    ["GPX sin tracks", gpxFile([]), "NO_TRACKS"],
  ])("%s: 422 y no se guarda nada", async (_name, file, code) => {
    const res = await c.upload(file);

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe(code);
    expect(res.body.error.message).not.toBe("");
    await empty();
  });
});

describe("Cuerpo de la importación", () => {
  it("sin sesión responde 401 antes de leer el cuerpo", async () => {
    const { port } = c.t.server.address() as { port: number };
    const status = await new Promise<number>((resolve, reject) => {
      // Anuncia un archivo que nunca llega: la respuesta no puede esperarlo.
      const pending = httpRequest(
        {
          host: "127.0.0.1",
          port,
          path: "/api/v1/importaciones",
          method: "POST",
          headers: { "Content-Length": 10 * MAX_FILE_BYTES },
          timeout: 3000,
        },
        (response) => {
          resolve(response.statusCode!);
          pending.destroy();
        },
      );
      pending.on("timeout", () => reject(new Error("Ha esperado al cuerpo")));
      pending.on("error", reject);
      pending.flushHeaders();
    });

    expect(status).toBe(401);
  });

  it("las demás operaciones conservan su límite", async () => {
    const res = await request(c.t.server)
      .post("/api/v1/sesion")
      .send({ correo: ANA, clave: "x".repeat(200_000) });

    expect(res.status).toBe(413);
  });

  it("se documenta como binario", async () => {
    const { body } = await request(c.t.server).get("/api/v1/openapi.json");

    expect(body.paths["/api/v1/importaciones"].post.requestBody.content).toEqual({
      "application/octet-stream": { schema: { type: "string", format: "binary" } },
    });
  });
});

describe("Conservación de los datos importados", () => {
  it("Puntos de mala calidad: imprecisos y saltos se guardan aunque no cuenten", async () => {
    const list = line();
    list[10] = { ...list[10]!, prec: 500 };
    list[20] = { ...list[20]!, north: 50_000 };

    const [result] = await c.results(jsonFile(list));

    const saved = await points(result!.ruta!.id);
    expect(saved).toHaveLength(61);
    expect(saved[10]!.accuracy).toBe(500);
    expect(await c.routes()).toMatchObject([{ puntos: 61, puntos_validos: 59 }]);
  });

  it("Puntos descartados: se importa sin ellos y avisa de cuántos", async () => {
    const list = line();
    list[3] = { ...list[3]!, north: 2e7 };
    list[4] = { ...list[4]!, north: 2e7 };

    const [result] = await c.results(jsonFile(list));

    expect(result!.avisos).toEqual([
      {
        codigo: "POINTS_DISCARDED",
        mensaje: "Se han descartado 2 puntos sin hora o coordenadas válidas",
      },
    ]);
    expect(await points(result!.ruta!.id)).toHaveLength(59);
  });

  it("Distancia cero: con 2 puntos válidos se importa", async () => {
    const [result] = await c.results(jsonFile(line(2, 0)));

    expect(result).toMatchObject({ estado: "importada", ruta: { distanciaMetros: 0 } });
  });

  it("Original intacto: el archivo guardado es idéntico al enviado", async () => {
    const file = Buffer.from(`\ufeff${gpx().replaceAll("><", ">\r\n<")}`);

    const [result] = await c.results(file);

    expect((await original(c.ids.ana, result!.ruta!.id)).equals(file)).toBe(true);
    expect((await c.files()).map((row) => row.tipo)).toEqual(["original", "trazado"]);
  });

  it("Original intacto: también con 25 MB que no se pueden comprimir", async () => {
    const file = randomBytes(MAX_FILE_BYTES);
    const packed = await pack(file);
    expect(packed.data.length).toBeGreaterThan(MAX_FILE_BYTES);

    const id = await saveFile(c.t.db, c.ids.ana, "original", packed, c.t.now());

    expect(await count("archivos_partes")).toBe(26);
    expect((await loadFile(c.t.db, c.ids.ana, id)).equals(file)).toBe(true);
    // Otra cuenta no puede leerlo.
    await expect(loadFile(c.t.db, c.ids.berta, id)).rejects.toThrow();
  });

  it("Fallo al guardar: no queda guardada ninguna parte del archivo", async () => {
    await sql`CREATE TRIGGER fallo BEFORE INSERT ON rutas FOR EACH ROW
      IF NEW.nombre = 'Falla' THEN SIGNAL SQLSTATE '45000'; END IF`.execute(c.t.db);
    try {
      const file = gpxFile([
        { name: "Bien", segments: [line()] },
        { name: "Falla", segments: [line(61, 2, 1, 3600)] },
      ]);

      const res = await c.upload(file);

      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe("INTERNAL_ERROR");
      await empty();
    } finally {
      await sql`DROP TRIGGER fallo`.execute(c.t.db);
    }
  });
});

describe("Rutas repetidas", () => {
  const unchanged = async (action: () => Promise<unknown>) => {
    const before = [await c.routes(), await c.files()];
    await action();
    expect([await c.routes(), await c.files()]).toEqual(before);
  };

  it("Mismo JSON: repetida por su identificador, reemplazable y sin cambios", async () => {
    const [first] = await c.results(jsonFile());

    await unchanged(async () => {
      // Los puntos son otros: entre dos JSON solo cuenta el identificador.
      const [second] = await c.results(jsonFile(line(20, 3, 1, 9000)));
      expect(second).toMatchObject({
        estado: "repetida",
        ruta: first!.ruta,
        reemplazable: true,
        motivo: { codigo: "ALREADY_IMPORTED" },
      });
    });
  });

  it("Mismo GPX: extremos dentro del margen, repetida y reemplazable", async () => {
    const [first] = await c.results(track());

    await unchanged(async () => {
      for (const list of [
        line(),
        moved("first", 1),
        moved("first", -1),
        moved("last", 1),
        moved("first", 0, 9.98),
        moved("last", 0, -9.98),
      ]) {
        const [result] = await c.results(track(list));
        expect(result).toMatchObject({
          estado: "repetida",
          ruta: { id: first!.ruta!.id },
          reemplazable: true,
        });
      }
    });
  });

  it.each([
    ["primer punto, hora", moved("first", -1.001)],
    ["último punto, hora", moved("last", 1.001)],
    ["primer punto, distancia", moved("first", 0, -10.03)],
    ["último punto, distancia", moved("last", 0, 10.03)],
  ])("Fuera del margen: %s, se importa como ruta nueva", async (_name, list) => {
    await c.results(track());

    const [result] = await c.results(track(list));

    expect(result!.estado).toBe("importada");
    expect(await count("rutas")).toBe(2);
  });

  it("GPX después del JSON: repetida sin opción de reemplazar", async () => {
    const [first] = await c.results(jsonFile());

    await unchanged(async () => {
      const [second] = await c.results(appGpx());
      expect(second).toMatchObject({
        estado: "repetida",
        ruta: { id: first!.ruta!.id },
        reemplazable: false,
        motivo: { codigo: "BETTER_VERSION_EXISTS" },
      });
    });
  });

  it("Repetida dentro del archivo: el primero se importa y el segundo es repetida", async () => {
    const same = { segments: [line()] };

    const results = await c.results(gpxFile([same, same]));

    expect(results.map((r) => r.estado)).toEqual(["importada", "repetida"]);
    expect(results[1]!.ruta!.id).toBe(results[0]!.ruta!.id);
    expect(await count("rutas")).toBe(1);
  });

  it.each([
    ["JSON", jsonFile()],
    ["GPX", gpxFile()],
  ])("Subidas simultáneas: el mismo %s dos veces solo crea una ruta", async (_name, file) => {
    for (let i = 0; i < 5; i++) {
      await c.clear();
      const both = await Promise.all([c.results(file), c.results(file)]);

      expect(both.map(([r]) => r!.estado).sort()).toEqual(["importada", "repetida"]);
      expect(await count("rutas")).toBe(1);
      expect(await count("archivos")).toBe(2);
    }
  });

  it("Misma ruta en otra cuenta: cada persona tiene la suya", async () => {
    const [ana] = await c.results(jsonFile());

    const [berta] = await c.results(jsonFile(), { cookie: c.cookies.berta });

    expect(berta).toMatchObject({ estado: "importada", motivo: null });
    expect(berta!.ruta!.id).not.toBe(ana!.ruta!.id);
    const [gpxOfBerta] = await c.results(track(line(61, 2, 1, 7200)), { cookie: c.cookies.berta });
    const [gpxOfAna] = await c.results(track(line(61, 2, 1, 7200)));
    expect([gpxOfBerta!.estado, gpxOfAna!.estado]).toEqual(["importada", "importada"]);
  });
});

describe("Prioridad del JSON", () => {
  const json = () => jsonFile(line(), { duracionSegundos: 55 });

  it("JSON después del GPX: queda una ruta con los datos del JSON y se avisa", async () => {
    const [first] = await c.results(appGpx());

    const [second] = await c.results(json());

    expect(second).toMatchObject({
      estado: "reemplazada",
      ruta: { id: first!.ruta!.id, tiempoActivoSegundos: 55 },
      avisos: [{ codigo: "REPLACED_GPX" }],
    });
    expect(await c.routes()).toMatchObject([
      { origen: "json", app_id: "ficticia-1", tiempo_activo_ms: 55_000 },
    ]);
    expect((await original(c.ids.ana, first!.ruta!.id)).equals(json())).toBe(true);
    expect(await count("archivos")).toBe(2);
  });

  it("El orden no influye: la ruta guardada es la del JSON", async () => {
    const saved = async (files: Buffer[]) => {
      await c.clear();
      for (const file of files) await c.results(file);
      return (await c.routes()).map(
        ({ origen, app_id, distancia, tiempo_activo_ms, puntos, actividad }) => ({
          origen,
          app_id,
          distancia,
          tiempo_activo_ms,
          puntos,
          actividad,
        }),
      );
    };

    const jsonFirst = await saved([json(), appGpx()]);

    expect(await saved([appGpx(), json()])).toEqual(jsonFirst);
    expect(jsonFirst).toMatchObject([{ origen: "json", tiempo_activo_ms: 55_000 }]);
  });
});

describe("Reemplazar una ruta", () => {
  /** El mismo recorrido con la primera mitad más rápida y más puntos. */
  const better = () => jsonFile(line(121, 1), { actividad: "caminar" });

  it("Reemplazo solicitado: mantiene identificador y nombre, con las cifras nuevas", async () => {
    const [first] = await c.results(jsonFile());
    const id = first!.ruta!.id;
    await c.t.db.updateTable("rutas").set({ nombre: "Mi ruta" }).execute();

    const [second] = await c.results(better(), { replace: id });

    expect(second).toMatchObject({
      estado: "reemplazada",
      nombre: "Mi ruta",
      ruta: { id, actividad: "caminar", tiempoActivoSegundos: 120 },
    });
    expect(await c.routes()).toMatchObject([
      { id, nombre: "Mi ruta", actividad: "caminar", puntos: 121 },
    ]);
    expect(await points(id)).toHaveLength(121);
  });

  it("toma el nombre del archivo nuevo si la ruta no tenía", async () => {
    const [first] = await c.results(track());

    await c.results(gpxFile([{ name: "Nuevo", segments: [line()] }]), {
      replace: first!.ruta!.id,
    });

    expect(await c.routes()).toMatchObject([{ nombre: "Nuevo", actividad: "otras" }]);
  });

  it("Solo la ruta indicada: las demás no se importan ni se modifican", async () => {
    const [first] = await c.results(track());
    const other = await c.results(track(line(61, 2, 1, 3600)));
    const before = (await c.routes()).find((row) => row.id === other[0]!.ruta!.id);
    const file = gpxFile([
      { segments: [line(61, 2, 1, 3600)] },
      { segments: [line(61, 2, 1, 7200)] },
      { segments: [line()] },
    ]);

    const results = await c.results(file, { replace: first!.ruta!.id });

    expect(results).toMatchObject([{ indice: 2, estado: "reemplazada" }]);
    expect(await count("rutas")).toBe(2);
    expect((await c.routes()).find((row) => row.id === before!.id)).toEqual(before);
  });

  it("Original anterior: se elimina cuando ninguna ruta lo usa", async () => {
    const [first] = await c.results(jsonFile());
    const old = (await c.files()).map((row) => row.id);

    await c.results(better(), { replace: first!.ruta!.id });

    const files = await c.files();
    expect(files).toHaveLength(2);
    expect(files.filter((row) => old.includes(row.id))).toEqual([]);
    expect(await count("archivos_partes")).toBe(2);
  });

  it("Original compartido: se conserva para las demás rutas del GPX", async () => {
    const shared = gpxFile([{ segments: [line()] }, { segments: [line(61, 2, 1, 3600)] }]);
    const [first, second] = await c.results(shared);

    await c.results(track(), { replace: first!.ruta!.id });

    expect(await count("rutas")).toBe(2);
    expect((await original(c.ids.ana, second!.ruta!.id)).equals(shared)).toBe(true);
    expect((await original(c.ids.ana, first!.ruta!.id)).equals(track())).toBe(true);
  });

  it("El archivo no coincide: 409 ROUTE_MISMATCH y no cambia nada", async () => {
    const [fromJson] = await c.results(jsonFile());
    const [fromGpx] = await c.results(track(line(61, 2, 1, 3600)));
    const before = [await c.routes(), await c.files()];

    for (const [file, id] of [
      [track(line(61, 2, 1, 7200)), fromGpx!.ruta!.id],
      [appGpx(), fromJson!.ruta!.id],
      [jsonFile(line(61, 2, 1, 7200), { id: "otra" }), fromJson!.ruta!.id],
      [jsonFile(line(), { fin: undefined }), fromJson!.ruta!.id],
      // Su identificador ya es de otra ruta, aunque los extremos coincidan con el GPX.
      [jsonFile(line(61, 2, 1, 3600)), fromGpx!.ruta!.id],
    ] as const) {
      const res = await c.upload(file, { replace: id });

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe("ROUTE_MISMATCH");
    }
    expect([await c.routes(), await c.files()]).toEqual(before);
  });

  it("rechaza un identificador de ruta mal escrito", async () => {
    const res = await c.upload(jsonFile(), { replace: "siete" });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});
