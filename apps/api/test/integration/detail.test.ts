import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { haversine } from "../../src/calculations/movement.ts";
import { gpx, jsonFile, lat, line, LON } from "../fixtures/tracks.ts";
import { type ImportContext, importContext } from "./imports.helpers.ts";

let c: ImportContext;

beforeAll(async () => {
  c = await importContext();
});
afterAll(() => c.t.close());
beforeEach(() => c.clear());

const imported = async (file: Buffer) => (await c.results(file))[0]!.ruta!.id;

const path = (id: number, cookie = c.cookies.ana) =>
  request(c.t.server).get(`/api/v1/rutas/${id}/trazado`).set("Cookie", cookie);

interface Sample {
  x: number;
  y: number;
  lat: number;
  lon: number;
}

describe("Consulta del trazado", () => {
  it("Pausas separadas: dos tramos sin unir", async () => {
    const id = await imported(
      Buffer.from(gpx([{ segments: [line(31), line(31, 2, 1, 600)] }])),
    );

    const res = await path(id);

    expect(res.status).toBe(200);
    expect(res.body.tramos).toHaveLength(2);
    expect(res.body.tramos[0].at(-1)).toEqual([expect.closeTo(lat(60), 6), LON]);
    expect(res.body.tramos[1][0]).toEqual([lat(0), LON]);
    expect(res.body.inicio).toEqual(res.body.tramos[0][0]);
    expect(res.body.fin).toEqual(res.body.tramos[1].at(-1));
  });

  it("Puntos que no se dibujan: ni imprecisos ni saltos imposibles", async () => {
    const points = line(61);
    const imprecise = { ...points[20]!, north: 5000, prec: 100 };
    const jump = { ...points[40]!, north: 9000 };
    points.splice(20, 1, imprecise);
    points.splice(40, 1, jump);
    const id = await imported(jsonFile(points));

    const { tramos } = (await path(id)).body;

    const latitudes = tramos.flat().map(([latitude]: number[]) => latitude!);
    expect(Math.max(...latitudes)).toBeLessThanOrEqual(lat(120) + 1e-6);
  });

  it("Trazado fiel: ningún punto que cuenta queda a más de 2 metros", async () => {
    const points = line(600, 0.7);
    const id = await imported(jsonFile(points, { actividad: "caminar" }));

    const drawn = ((await path(id)).body.tramos as [number, number][][])
      .flat()
      .map(([latitude, longitude]) => ({ lat: latitude, lon: longitude }));

    expect(drawn.length).toBeLessThan(points.length);
    for (const p of points) {
      const original = { lat: lat(p.north), lon: LON };
      expect(Math.min(...drawn.map((d) => haversine(original, d)))).toBeLessThanOrEqual(2.1);
    }
  });

  it.each([
    ["en un solo tramo", undefined],
    ["con un tramo por punto", true],
  ])("Trazado enorme: como máximo 20.000 puntos %s", async (_name, split) => {
    const points = line(100_000, 3).map((p, i) => (split ? { ...p, seg: i } : p));
    const id = await imported(jsonFile(points, { actividad: "bicicleta" }));

    const res = await path(id);

    expect(res.status).toBe(200);
    expect(res.body.tramos.flat().length).toBeLessThanOrEqual(20_000);
    expect(res.body.inicio).not.toBeNull();
    expect(res.body.fin).not.toBeNull();
  });

  it("Trazado ajeno: 404 como si no existiera, también como administrador", async () => {
    const id = await imported(jsonFile());
    const missing = await path(id + 1000, c.cookies.berta);

    for (const cookie of [c.cookies.berta, c.cookies.admin]) {
      const res = await path(id, cookie);

      expect(res.status).toBe(404);
      expect(res.body).toEqual(missing.body);
      expect(res.body.error.code).toBe("NOT_FOUND");
    }
  });
});

describe("Límite de parciales", () => {
  /** Dos puntos cada 89 días, muy separados: poco archivo y muchos parciales. */
  const sparse = () =>
    jsonFile(
      [
        { at: 0, north: 0 },
        { at: 89 * 86_400, north: 600_000 },
      ],
      { actividad: "otras", duracionSegundos: 89 * 86_400 },
    );

  it("Paso demasiado pequeño: las demás cifras, ningún parcial y 200 metros", async () => {
    const id = await imported(sparse());

    const res = await c.statistics(id, { paso: 100 });

    expect(res.status).toBe(200);
    expect(res.body.resumen.distanciaMetros).toBeCloseTo(600_000, -2);
    expect(res.body).toMatchObject({ parciales: [], parcialesOmitidos: true, pasoSugerido: 200 });
    const fits = (await c.statistics(id, { paso: 200 })).body;
    expect(fits.parcialesOmitidos).toBe(false);
    expect(fits.pasoSugerido).toBeNull();
    expect(fits.parciales).toHaveLength(3000);
  });

  it("Demasiados minutos: se omite la distancia por minuto y se indica", async () => {
    const id = await imported(sparse());

    const res = await c.statistics(id);

    expect(res.body).toMatchObject({ porMinuto: [], porMinutoOmitido: true });
    const short = await imported(jsonFile(line(), { id: "corta" }));
    expect((await c.statistics(short)).body.porMinutoOmitido).toBe(false);
  });

  it("Archivo pequeño con muchos parciales: menos de 1 MB de respuesta", async () => {
    const id = await imported(sparse());

    for (const query of [
      { paso: 100 },
      { modo: "tiempo", paso: 60 },
    ] as Record<string, string | number>[]) {
      const res = await c.statistics(id, query);

      expect(res.body.parciales).toEqual([]);
      expect(res.text.length).toBeLessThan(1024 * 1024);
    }
  });
});

describe("Posición de las muestras", () => {
  it("Coordenadas de una muestra: cada una lleva las de su punto", async () => {
    const id = await imported(jsonFile(line(101)));

    const { series, ruta } = (await c.statistics(id)).body;

    expect(ruta.origen).toBe("json");
    for (const samples of Object.values(series) as Sample[][]) {
      expect(samples.length).toBeGreaterThan(0);
      for (const sample of samples) expect(sample.lon).toBe(LON);
    }
    // A 2 m/s, la muestra del segundo t está en el metro 2t.
    for (const { x, lat: latitude } of series.distancia as Sample[]) {
      expect(latitude).toBe(lat(x * 2));
    }
    // Con menos de 240 puntos, hay una muestra de altitud por punto y en su orden.
    for (const samples of [series.altitud, series.altitudTiempo] as Sample[][]) {
      expect(samples.map((sample) => sample.lat)).toEqual(line(101).map((p) => lat(p.north)));
    }
  });
});
