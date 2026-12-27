import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { type FakePoint, line } from "../fixtures/tracks.ts";
import { type OrganizeContext, organizeContext } from "./organize.helpers.ts";

let c: OrganizeContext;

beforeAll(async () => {
  c = await organizeContext();
});
afterAll(() => c.t.close());
beforeEach(async () => {
  await c.reset();
  await zone("Europe/Madrid");
});

const zone = (zona_horaria: string) =>
  c.t.db.updateTable("cuentas").set({ zona_horaria }).where("id", "=", c.ids.ana).execute();

const BASE = Date.parse("2026-05-01T08:00:00.000Z");
/** Segundos desde el 1 de mayo de 2026 a las 08:00 UTC. */
const at = (instant: string) => (Date.parse(instant) - BASE) / 1000;

interface Options {
  activity?: string;
  count?: number;
  cookie?: string;
  points?: (list: FakePoint[]) => FakePoint[];
}

/** Una ruta ficticia que empieza en ese instante, a 2 m/s. */
const route = (
  instant: string,
  { activity = "correr", count = 61, cookie, points = (list) => list }: Options = {},
) =>
  c.route(
    { actividad: activity },
    { ...(cookie ? { cookie } : {}), points: points(line(count, 2, 1, at(instant))) },
  );

const withoutAltitude = (list: FakePoint[]) =>
  list.map(({ at, north }) => ({ at, north }));
const level = (list: FakePoint[]) => list.map((point) => ({ ...point, alt: 500 }));

type Query = Record<string, string | string[]>;

const statistics = (query: Query = {}, cookie?: string) =>
  c.get("/estadisticas", cookie).query(query);
const best = (query: Query = {}, cookie?: string) =>
  c.get("/estadisticas/records", cookie).query(query);

interface Part {
  desde: string;
  rutas: number;
  distanciaMetros: number;
  tiempoActivoSegundos: number;
  desnivelPositivoMetros: number;
}

const EMPTY = {
  rutas: 0,
  distanciaMetros: 0,
  tiempoActivoSegundos: 0,
  desnivelPositivoMetros: 0,
  rutasSinAltitud: 0,
  velocidadMedia: null,
};
const NO_RECORDS = { distancia: null, tiempoActivo: null, desnivelPositivo: null };

async function tag(id: number, etiquetas: string[], cookie?: string) {
  expect((await c.edit(id, { etiquetas }, cookie)).status).toBe(200);
}

describe("Estadísticas de un periodo", () => {
  it("Semana entre dos años: del 28 de diciembre al 3 de enero, con siete tramos", async () => {
    await route("2026-12-27T10:00:00Z");
    await route("2026-12-28T10:00:00Z");
    await route("2027-01-03T10:00:00Z");
    await route("2027-01-04T10:00:00Z");

    const res = await statistics({ periodo: "semana", fecha: "2026-12-31" });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      periodo: "semana",
      desde: "2026-12-28",
      hasta: "2027-01-03",
      totales: { rutas: 2 },
      sinFiltros: { cuenta: 4, periodo: 2 },
    });
    expect(res.body.tramos.map((p: Part) => [p.desde, p.rutas])).toEqual([
      ["2026-12-28", 1],
      ["2026-12-29", 0],
      ["2026-12-30", 0],
      ["2026-12-31", 0],
      ["2027-01-01", 0],
      ["2027-01-02", 0],
      ["2027-01-03", 1],
    ]);
  });

  it("Mes por días: 29 tramos en orden y los vacíos a 0", async () => {
    await route("2028-02-03T10:00:00Z");
    await route("2028-02-29T10:00:00Z");

    const { body } = await statistics({ periodo: "mes", fecha: "2028-02-10" });

    const parts = body.tramos as Part[];
    expect(parts.map((p) => p.desde)).toEqual(
      Array.from({ length: 29 }, (_, i) => `2028-02-${String(i + 1).padStart(2, "0")}`),
    );
    const empty = parts.filter((p) => p.rutas === 0);
    expect(empty).toHaveLength(27);
    for (const part of empty) expect(part).toEqual({ desde: part.desde, ...EMPTY });
  });

  it("Año por meses: doce tramos con sus sumas y los totales de las tres", async () => {
    await route("2026-05-02T10:00:00Z");
    await route("2026-05-20T10:00:00Z");
    await route("2026-06-05T10:00:00Z", { count: 91 });
    await route("2025-06-05T10:00:00Z");

    const { body } = await statistics({ periodo: "anual", fecha: "2026-09-15" });

    const parts = body.tramos as Part[];
    expect(body).toMatchObject({ desde: "2026-01-01", hasta: "2026-12-31" });
    expect(parts).toHaveLength(12);
    expect(parts.map((p) => p.rutas)).toEqual([0, 0, 0, 0, 2, 1, 0, 0, 0, 0, 0, 0]);
    expect(parts[5]!.tiempoActivoSegundos).toBe(90);
    expect(body.totales).toMatchObject({ rutas: 3, tiempoActivoSegundos: 210 });
    expect(body.totales.distanciaMetros).toBeCloseTo(
      parts[4]!.distanciaMetros + parts[5]!.distanciaMetros,
      6,
    );
  });

  it("Periodo por defecto: el mes actual en la zona de la cuenta", async () => {
    // El reloj está el 1 de mayo a las 08:00 UTC: en Honolulu aún es 30 de abril.
    expect((await statistics()).body).toMatchObject({
      periodo: "mes",
      desde: "2026-05-01",
      hasta: "2026-05-31",
    });
    await zone("Pacific/Honolulu");
    expect((await statistics()).body).toMatchObject({ periodo: "mes", desde: "2026-04-01" });
  });

  it.each([
    [{ periodo: "trimestre" }, "periodo"],
    [{ actividad: "volar" }, "actividad"],
    [{ fecha: "2026-02-30" }, "fecha"],
    [{ fecha: "1000-01-05" }, "fecha"],
    [{ fecha: "9999-12-27" }, "fecha"],
    [{ etiqueta: "monte" }, "etiqueta"],
  ] as [Query, string][])("Parámetros no válidos: %o responde 400", async (query, field) => {
    const res = await statistics(query);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.details[0].field).toContain(field);
  });

  it("admite las fechas límite", async () => {
    for (const periodo of ["semana", "mes", "anual"]) {
      for (const fecha of ["1000-01-06", "9999-12-26"]) {
        expect((await statistics({ periodo, fecha })).status).toBe(200);
      }
    }
  });
});

describe("Día de cada ruta en el panel", () => {
  it("Ruta que cruza la medianoche: cuenta entera el día en que empezó", async () => {
    // Las 23:30 del 31 de mayo en Madrid, y una hora de recorrido.
    await route("2026-05-31T21:30:00Z", { count: 3601 });

    const may = (await statistics({ fecha: "2026-05-01" })).body;
    const june = (await statistics({ fecha: "2026-06-01" })).body;

    expect(may.tramos[30]).toMatchObject({
      desde: "2026-05-31",
      rutas: 1,
      tiempoActivoSegundos: 3600,
    });
    expect(june.totales.rutas).toBe(0);
  });

  it("Otra zona horaria: deja de contar en abril y cuenta en mayo", async () => {
    await route("2026-04-30T23:30:00Z");
    const count = async (fecha: string) => (await statistics({ fecha })).body.totales.rutas;

    await zone("UTC");
    expect([await count("2026-04-01"), await count("2026-05-01")]).toEqual([1, 0]);
    await zone("Europe/Madrid");
    expect([await count("2026-04-01"), await count("2026-05-01")]).toEqual([0, 1]);
  });
});

describe("Cifras del panel", () => {
  it("Mismas sumas que el historial: rutas, distancia y tiempo activo", async () => {
    const first = await route("2026-05-02T10:00:00Z", { activity: "senderismo" });
    const second = await route("2026-05-09T10:00:00Z", { activity: "senderismo", count: 301 });
    const third = await route("2026-05-10T10:00:00Z", { activity: "senderismo" });
    await route("2026-05-11T10:00:00Z", { activity: "bicicleta" });
    await route("2026-04-11T10:00:00Z", { activity: "senderismo" });
    for (const id of [first, second]) await tag(id, ["Monte"]);
    await tag(third, ["Río"]);
    const query = { actividad: "senderismo", etiqueta: String(await c.tagId("Monte")) };

    const panel = (await statistics({ fecha: "2026-05-01", ...query })).body.totales;
    const history = (
      await c.get("/rutas").query({ desde: "2026-05-01", hasta: "2026-05-31", ...query })
    ).body.totales;

    expect(panel.rutas).toBe(2);
    expect(panel.rutas).toBe(history.rutas);
    expect(panel.distanciaMetros).toBeCloseTo(history.distanciaMetros, 6);
    expect(panel.tiempoActivoSegundos).toBe(history.tiempoActivoSegundos);
    expect(panel.desnivelPositivoMetros).toBeCloseTo(history.desnivelPositivoMetros, 6);
  });

  it("cuenta las rutas sin altitud y no suma su desnivel", async () => {
    await route("2026-05-02T10:00:00Z", { points: withoutAltitude });
    await route("2026-05-03T10:00:00Z", { points: level });

    const { body } = await statistics({ fecha: "2026-05-01" });

    expect(body.totales).toMatchObject({ rutas: 2, rutasSinAltitud: 1, desnivelPositivoMetros: 0 });
    expect(body.tramos[1]).toMatchObject({ rutasSinAltitud: 1, desnivelPositivoMetros: null });
  });
});

describe("Filtros del panel", () => {
  it("Actividad y etiquetas: solo cuentan las de esa actividad con ambas", async () => {
    const both = await route("2026-05-02T10:00:00Z", { activity: "senderismo" });
    const one = await route("2026-05-03T10:00:00Z", { activity: "senderismo", count: 601 });
    const other = await route("2026-05-04T10:00:00Z", { activity: "bicicleta", count: 601 });
    await tag(both, ["Monte", "Río"]);
    await tag(one, ["Monte"]);
    await tag(other, ["Monte", "Río"]);
    const query = {
      actividad: "senderismo",
      etiqueta: [String(await c.tagId("Monte")), String(await c.tagId("Río"))],
    };

    const { body } = await statistics({ fecha: "2026-05-01", ...query });
    const records = (await best(query)).body;

    expect(body.totales.rutas).toBe(1);
    expect((body.tramos as Part[]).filter((p) => p.rutas).map((p) => p.desde)).toEqual([
      "2026-05-02",
    ]);
    expect(records.distancia.ruta.id).toBe(both);
    expect(records.tiempoActivo.ruta.id).toBe(both);
    expect(body.sinFiltros).toEqual({ cuenta: 3, periodo: 3 });
  });

  it("Reparto con una actividad elegida: totales de senderismo y las dos en el reparto", async () => {
    await route("2026-05-02T10:00:00Z", { activity: "senderismo" });
    await route("2026-05-03T10:00:00Z", { activity: "bicicleta", count: 121 });

    const { body } = await statistics({ fecha: "2026-05-01", actividad: "senderismo" });

    expect(body.totales).toMatchObject({ rutas: 1, tiempoActivoSegundos: 60 });
    expect(
      (body.actividades as { actividad: string; rutas: number }[]).map((a) => a.actividad),
    ).toEqual(["senderismo", "bicicleta"]);
  });

  it("Etiqueta desconocida: la ajena responde igual que la inexistente", async () => {
    await route("2026-05-02T10:00:00Z");
    const foreign = await route("2026-05-02T10:00:00Z", { cookie: c.cookies.berta });
    await tag(foreign, ["Ajena"], c.cookies.berta);
    const answers = [String(await c.tagId("Ajena", c.cookies.berta)), "4294967295"];

    const results = [];
    for (const etiqueta of answers) {
      const figures = await statistics({ fecha: "2026-05-01", etiqueta });
      const records = await best({ etiqueta });
      expect([figures.status, records.status]).toEqual([200, 200]);
      expect(figures.body.totales).toEqual(EMPTY);
      expect(figures.body.actividades).toEqual([]);
      expect(records.body).toEqual(NO_RECORDS);
      results.push([figures.body, records.body]);
    }
    expect(results[0]).toEqual(results[1]);
  });
});

describe("Récords", () => {
  it("Récords históricos: la ruta más larga de hace cinco años", async () => {
    const old = await route("2021-05-02T10:00:00Z", { count: 901 });
    await c.edit(old, { nombre: "Senda antigua" });
    await route("2026-05-02T10:00:00Z");

    const { body } = await best();

    expect(body.distancia).toEqual({
      valor: expect.closeTo(1800, -1),
      ruta: {
        id: old,
        nombre: "Senda antigua",
        actividad: "correr",
        inicio: "2021-05-02T10:00:00.000Z",
      },
    });
    expect(body.tiempoActivo).toMatchObject({ valor: 900, ruta: { id: old } });
    expect(body.desnivelPositivo.ruta.id).toBe(old);
  });

  it("Empate: gana la que empezó antes", async () => {
    await route("2026-05-03T10:00:00Z");
    const earlier = await route("2026-05-02T10:00:00Z");

    const { body } = await best();

    expect(body.distancia.ruta.id).toBe(earlier);
    expect(body.tiempoActivo.ruta.id).toBe(earlier);
  });

  it("Récord sin valor: sin desnivel no hay récord y los demás sí", async () => {
    await route("2026-05-02T10:00:00Z", { points: level });
    await route("2026-05-03T10:00:00Z", { points: withoutAltitude });

    const { body } = await best();

    expect(body.desnivelPositivo).toBeNull();
    expect(body.distancia).not.toBeNull();
    expect(body.tiempoActivo).not.toBeNull();
  });
});

describe("Privacidad del panel", () => {
  it("Rutas ajenas en el panel: ni datos ni recuentos de otra cuenta", async () => {
    const own = await route("2026-05-02T10:00:00Z", { cookie: c.cookies.admin });
    await route("2026-05-03T10:00:00Z", { count: 901 });
    await route("2026-05-04T10:00:00Z", { count: 901 });

    const { body } = await statistics({ fecha: "2026-05-01" }, c.cookies.admin);
    const records = (await best({}, c.cookies.admin)).body;

    expect(body.totales).toMatchObject({ rutas: 1, tiempoActivoSegundos: 60 });
    expect(body.actividades).toHaveLength(1);
    expect(body.sinFiltros).toEqual({ cuenta: 1, periodo: 1 });
    for (const record of Object.values(records) as { ruta: { id: number } }[]) {
      expect(record.ruta.id).toBe(own);
    }
  });

  it("Papelera y panel: deja de contar y al restaurarla vuelve a contar", async () => {
    const short = await route("2026-05-02T10:00:00Z");
    const long = await route("2026-05-03T10:00:00Z", { count: 901 });
    const read = async () => {
      const { totales, sinFiltros } = (await statistics({ fecha: "2026-05-01" })).body;
      return [totales.rutas, sinFiltros.cuenta, (await best()).body.distancia.ruta.id];
    };

    expect((await c.trash([long])).status).toBe(204);
    expect(await read()).toEqual([1, 1, short]);
    expect((await c.restore([long])).status).toBe(204);
    expect(await read()).toEqual([2, 2, long]);
  });

  it.each(["/estadisticas", "/estadisticas/records"])(
    "Panel sin sesión: %s responde 401",
    async (path) => {
      const res = await c.get(path, "");

      expect(res.status).toBe(401);
    },
  );

  it("las dos operaciones figuran en el documento OpenAPI", async () => {
    const { body } = await c.get("/openapi.json");

    expect(body.paths["/api/v1/estadisticas"].get.parameters.map((p: { name: string }) => p.name)).toEqual(
      ["periodo", "fecha", "actividad", "etiqueta"],
    );
    expect(body.paths["/api/v1/estadisticas/records"].get.responses["200"]).toBeDefined();
  });
});
