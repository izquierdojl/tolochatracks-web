import { monitorEventLoopDelay } from "node:perf_hooks";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { MAX_FILE_BYTES } from "../../src/routes/imports.ts";
import { BASE, gpx, jsonFile, lat, line, LON } from "../fixtures/tracks.ts";
import { type ImportContext, importContext } from "./imports.helpers.ts";

let c: ImportContext;

beforeAll(async () => {
  c = await importContext();
});
afterAll(() => c.t.close());
beforeEach(() => c.clear());

/** 30 minutos a 2 m/s: 3,6 km. */
const imported = async (file = jsonFile(line(1801))) => (await c.results(file))[0]!.ruta!;

describe("Consulta de las cifras", () => {
  it("Cifras de una ruta: resumen, detalle y parciales de 1 kilómetro", async () => {
    const { id } = await imported();

    const res = await c.statistics(id);

    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    const { ruta, resumen, parciales, porMinuto, series } = res.body;
    expect(ruta).toEqual({
      id,
      nombre: null,
      notas: null,
      etiquetas: [],
      accesorios: [],
      actividad: "correr",
      origen: "json",
      inicio: "2026-05-01T08:00:00.000Z",
      fin: "2026-05-01T08:30:00.000Z",
    });
    expect(resumen).toMatchObject({
      tiempoActivoSegundos: 1800,
      tiempoTotalSegundos: 1800,
      altitudMinimaMetros: 500,
      altitudMaximaMetros: 680,
      puntosValidos: 1801,
    });
    expect(resumen.distanciaMetros).toBeCloseTo(3598, -1);
    expect(resumen.velocidadMedia).toBeCloseTo(2, 1);
    expect(resumen.ritmoMedioSegundosPorKm).toBeCloseTo(500, -1);
    expect(parciales.map((p: { distanciaMetros: number }) => Math.round(p.distanciaMetros))).toEqual(
      [1000, 1000, 1000, 598],
    );
    expect(porMinuto).toHaveLength(30);
    expect(porMinuto[0].minuto).toBe(0);
    for (const serie of Object.values(series)) expect(serie).toHaveLength(240);
  });

  it("Parciales elegidos: de 5 minutos, y 5 minutos por defecto al pedir por tiempo", async () => {
    const { id } = await imported();

    const res = await c.statistics(id, { modo: "tiempo", paso: 300 });

    const durations = res.body.parciales.map(
      (p: { duracionSegundos: number }) => p.duracionSegundos,
    );
    expect(durations).toEqual([300, 300, 300, 300, 300, 300]);
    expect((await c.statistics(id, { modo: "tiempo" })).body.parciales).toEqual(res.body.parciales);
  });

  it.each([
    [{ paso: 300 }, "100, 200, 500, 1000, 5000, 10000"],
    [{ modo: "tiempo", paso: 1000 }, "60, 300, 600, 900, 1200, 1800, 2700, 3600"],
  ])("Paso no admitido: %o responde 400 con los pasos", async (query, steps) => {
    const { id } = await imported();

    const res = await c.statistics(id, query);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.details).toEqual([
      { field: "paso", message: expect.stringContaining(steps) },
    ]);
  });

  it("Resumen coherente: distancia y tiempo activo iguales que al importar", async () => {
    for (const file of [jsonFile(line(1801, 2, 1.0000007)), Buffer.from(gpx())]) {
      const route = await imported(file);

      const { resumen } = (await c.statistics(route.id)).body;

      expect(resumen.distanciaMetros).toBe(route.distanciaMetros);
      expect(resumen.tiempoActivoSegundos).toBe(route.tiempoActivoSegundos);
    }
  });
});

describe("Privacidad de las rutas", () => {
  it("Consultar una ruta ajena: 404 como si no existiera, también como administrador", async () => {
    const { id } = await imported();
    const missing = await c.statistics(id + 1000, {}, c.cookies.berta);

    for (const cookie of [c.cookies.berta, c.cookies.admin]) {
      const res = await c.statistics(id, {}, cookie);

      expect(res.status).toBe(404);
      expect(res.body).toEqual(missing.body);
      expect(res.body.error.code).toBe("NOT_FOUND");
    }
  });

  it("Reemplazar una ruta ajena: 404 y la ruta no cambia", async () => {
    const { id } = await imported();
    const before = [await c.routes(), await c.files()];

    for (const cookie of [c.cookies.berta, c.cookies.admin]) {
      const res = await c.upload(jsonFile(line(20)), { cookie, replace: id });

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe("NOT_FOUND");
    }
    expect([await c.routes(), await c.files()]).toEqual(before);
  });

  it("Eliminar la cuenta: se borran sus rutas, puntos y originales", async () => {
    const email = "carla@example.org";
    const carla = await c.t.seed({ email });
    const cookie = await c.t.signIn(email);
    await c.results(Buffer.from(gpx()), { cookie });
    await c.results(jsonFile(line(20, 2, 1, 7200)), { cookie });
    const { id: kept } = await imported();

    const res = await request(c.t.server)
      .post(`/api/v1/cuentas/${carla}/eliminar`)
      .set("Cookie", c.cookies.admin)
      .send({ correo: email });

    expect(res.status).toBe(204);
    expect((await c.routes()).map((row) => row.id)).toEqual([kept]);
    const files = await c.files();
    expect(files.map((row) => row.cuenta_id)).toEqual([c.ids.ana, c.ids.ana]);
    const parts = await c.t.db.selectFrom("archivos_partes").select("archivo_id").execute();
    expect(parts.map((row) => row.archivo_id).sort()).toEqual(files.map((row) => row.id).sort());
  });

  it("Desactivar la cuenta: al volver a activarla conserva sus rutas", async () => {
    const email = "diego@example.org";
    const diego = await c.t.seed({ email });
    const [result] = await c.results(jsonFile(), { cookie: await c.t.signIn(email) });
    const activate = (activa: boolean) =>
      request(c.t.server)
        .patch(`/api/v1/cuentas/${diego}`)
        .set("Cookie", c.cookies.admin)
        .send({ activa });

    expect((await activate(false)).status).toBe(200);
    expect((await activate(true)).status).toBe(200);

    const res = await c.statistics(result!.ruta!.id, {}, await c.t.signIn(email));
    expect(res.status).toBe(200);
  });

  it("Registros de una importación: sin coordenadas, nombres ni fragmentos", async () => {
    const name = "Camino secreto de la umbria";
    const file = Buffer.from(gpx([{ name, segments: [line()] }]));
    const damaged = [
      Buffer.from(`{"nombre": "${name}", "lat": ${lat(10)} mal`),
      Buffer.from(`{"puntos": [{"lat": ${lat(10)}, "lon": ${LON}, }]}`),
      file.subarray(0, file.length - 20),
    ];
    await c.results(file);
    await c.results(file);
    await c.results(jsonFile(line(61, 2, 1, 3600)));
    for (const broken of damaged) expect((await c.upload(broken)).status).toBe(422);
    // Un fallo de la base de datos cuyo mensaje lleva datos de la ruta.
    await c.clear();
    await c.t.db.schema
      .alterTable("rutas")
      .addUniqueConstraint("nombre_unico", ["nombre"])
      .execute();
    try {
      await c.results(file);
      const lines = c.t.lines;
      const res = await c.upload(
        Buffer.from(gpx([{ name, segments: [line(61, 2, 1, 3600)] }])),
      );
      expect(res.status).toBe(500);

      const written = lines.join("\n");
      expect(written).toContain("ER_DUP_ENTRY");
      for (const secret of [name, "41.0000", "-0.3", "lat", "<trk", "puntos"]) {
        expect(written).not.toContain(secret);
      }
    } finally {
      await c.t.db.schema.alterTable("rutas").dropConstraint("nombre_unico").execute();
    }
  });
});

describe("Rutas grandes", () => {
  /** Importa mientras pide el estado y la sesión; devuelve la mayor espera. */
  async function whileImporting(file: Buffer) {
    const delay = monitorEventLoopDelay({ resolution: 20 });
    delay.enable();
    let slowest = 0;
    let done = false;
    const upload = c.upload(file).then((res) => {
      done = true;
      return res;
    });
    while (!done) {
      const started = performance.now();
      expect((await request(c.t.server).get("/api/v1/health")).status).toBe(200);
      await request(c.t.server).get("/api/v1/sesion").set("Cookie", c.cookies.berta);
      slowest = Math.max(slowest, performance.now() - started);
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    delay.disable();
    return { res: await upload, slowest: Math.max(slowest, delay.max / 1e6) };
  }

  /** Puntos hasta rozar el límite, con lo que ocupan en cada formato. */
  function largest(head: string, point: (i: number) => string, separator: string, tail: string) {
    const parts: string[] = [];
    let size = head.length + tail.length;
    for (let i = 0; ; i++) {
      const next = point(i);
      size += next.length + separator.length;
      if (size > MAX_FILE_BYTES) break;
      parts.push(next);
    }
    return { file: Buffer.from(head + parts.join(separator) + tail), points: parts.length };
  }

  const at = (ms: number) => new Date(BASE + ms).toISOString();

  it.each([
    [
      "GPX",
      () =>
        largest(
          "<gpx><trk><trkseg>",
          (i) =>
            `<trkpt lat="${lat(i * 2)}" lon="${LON}"><ele>500.0</ele><time>${at(i * 1000)}</time></trkpt>`,
          "",
          "</trkseg></trk></gpx>",
        ),
    ],
    [
      "JSON",
      () =>
        largest(
          `{"formato":3,"id":"grande","inicio":"${at(0)}","fin":"${at(300_000_000)}",` +
            `"duracionSegundos":300000,"puntos":[`,
          (i) =>
            `{"lat":${lat(i * 2)},"lon":${LON},"t":"${at(i * 1000)}","alt":500,"prec":5,"vel":2}`,
          ",",
          "]}",
        ),
    ],
  ])("Archivo máximo: %s de 25 MB con un punto por segundo", async (_name, build) => {
    const { file, points } = build();
    expect(file.length).toBeGreaterThan(MAX_FILE_BYTES - 200);

    const { res, slowest } = await whileImporting(file);

    expect(res.body.resultados?.[0].estado).toBe("importada");
    expect(slowest).toBeLessThan(5000);
    expect(await c.routes()).toMatchObject([{ puntos: points }]);
    console.info(`${points} puntos: espera máxima ${Math.round(slowest)} ms`);
    const started = performance.now();
    const stats = await c.statistics(res.body.resultados[0].ruta.id, { paso: 100 });
    expect(stats.status).toBe(200);
    console.info(`cifras: ${Math.round(performance.now() - started)} ms`);
    expect(performance.now() - started).toBeLessThan(5000);
  });

  it("Puntos muy seguidos: 200 000 puntos separados por 1 ms no superan el límite", async () => {
    const points = line(200_000, 20, 0.001).map(({ at: seconds, north }) => ({
      at: seconds,
      north,
    }));

    const { res, slowest } = await whileImporting(jsonFile(points, { actividad: "otras" }));

    expect(res.body.resultados?.[0].estado).toBe("importada");
    expect(slowest).toBeLessThan(5000);
    console.info(`espera máxima ${Math.round(slowest)} ms`);
  });
});
