import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { gpxFile, jsonFile, line, type FakeTrack } from "../fixtures/tracks.ts";
import { type ImportContext, importContext } from "./imports.helpers.ts";

let c: ImportContext;

beforeAll(async () => {
  c = await importContext();
});
afterAll(() => c.t.close());
beforeEach(async () => {
  await c.clear();
  await zone("Europe/Madrid");
});

const zone = (zona_horaria: string) =>
  c.t.db.updateTable("cuentas").set({ zona_horaria }).where("id", "=", c.ids.ana).execute();

const HOUR = 3600;
const DAY = 24 * HOUR;
const BASE = Date.parse("2026-05-01T08:00:00.000Z");
/** Segundos desde el 1 de mayo a las 08:00 UTC. */
const at = (instant: string) => (Date.parse(instant) - BASE) / 1000;

const track = (from: number, type = "running", count = 61): FakeTrack => ({
  type,
  segments: [line(count, 2, 1, from)],
});

const importTracks = (tracks: FakeTrack[], cookie = c.cookies.ana) =>
  c.results(gpxFile(tracks), { cookie });

const get = (path: string, query: Record<string, string> = {}, cookie = c.cookies.ana) =>
  request(c.t.server).get(`/api/v1${path}`).query(query).set("Cookie", cookie);
const list = (query?: Record<string, string>, cookie?: string) => get("/rutas", query, cookie);
const month = (query?: Record<string, string>, cookie?: string) =>
  get("/rutas/calendario", query, cookie);

const starts = (body: { rutas: { inicio: string }[] }) => body.rutas.map((r) => r.inicio);

interface Page {
  rutas: { id: number; inicio: string; distanciaMetros: number }[];
  siguiente: string | null;
  totales: { rutas: number };
}

const EMPTY = {
  rutas: 0,
  distanciaMetros: 0,
  tiempoActivoSegundos: 0,
  desnivelPositivoMetros: 0,
};

/** 60 rutas en horas distintas, salvo dos que empiezan a la vez. */
const sixty = () =>
  importTracks([
    ...Array.from({ length: 59 }, (_, i) => track(i * HOUR)),
    // La misma hora que la número 35, entre las páginas 1 y 2.
    track(34 * HOUR, "running", 91),
  ]);

describe("Listado de rutas", () => {
  it("Páginas: 25, 25 y 10 en orden, sin repetir ni omitir ninguna", async () => {
    await sixty();

    const pages: Page[] = [];
    let cursor: string | null = null;
    do {
      const res = await list(cursor ? { cursor } : {});
      expect(res.status).toBe(200);
      pages.push(res.body as Page);
      cursor = pages.at(-1)!.siguiente;
    } while (cursor);

    expect(pages.map((p) => p.rutas.length)).toEqual([25, 25, 10]);
    const all = pages.flatMap((p) => p.rutas);
    expect(new Set(all.map((r) => r.id)).size).toBe(60);
    const order = [...all].sort((a, b) => b.inicio.localeCompare(a.inicio) || b.id - a.id);
    expect(all).toEqual(order);
    // Las dos con el mismo inicio quedan a ambos lados del corte.
    expect(pages[0]!.rutas[24]!.inicio).toBe(pages[1]!.rutas[0]!.inicio);
  });

  it("Importar entre dos páginas: la segunda continúa donde acabó la primera", async () => {
    await sixty();
    const first = (await list()).body as Page;
    const expected = (await list({ cursor: first.siguiente! })).body.rutas;

    await importTracks([track(30 * DAY)]);

    expect((await list({ cursor: first.siguiente! })).body.rutas).toEqual(expected);
  });

  it("Cuenta sin rutas: lista vacía y totales a 0", async () => {
    const res = await list();

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ rutas: [], siguiente: null, totales: EMPTY });
  });

  it.each(["no-es-una-referencia", "", Buffer.from("1.0").toString("base64url"), "MS4x="])(
    "Página no válida: «%s» responde 400",
    async (cursor) => {
      const res = await list({ cursor });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
      expect(res.body.error.details[0].field).toBe("cursor");
    },
  );

  it("cada ruta lleva sus datos y no sus coordenadas", async () => {
    const [result] = await c.results(jsonFile(line(1801)));

    const [route] = (await list()).body.rutas;

    expect(Object.keys(route).sort()).toEqual([
      "accesorios",
      "actividad",
      "desnivelPositivoMetros",
      "distanciaMetros",
      "etiquetas",
      "id",
      "inicio",
      "miniatura",
      "nombre",
      "tiempoActivoSegundos",
      "velocidadMediaTotal",
    ]);
    expect(route).toMatchObject({
      id: result!.ruta!.id,
      actividad: "correr",
      inicio: "2026-05-01T08:00:00.000Z",
      tiempoActivoSegundos: 1800,
    });
    expect(route.velocidadMediaTotal).toBeCloseTo(2, 1);
  });
});

describe("Filtros", () => {
  it("Actividad y fechas: ambas fechas incluidas", async () => {
    await importTracks([
      track(at("2026-04-30T10:00:00Z")),
      track(at("2026-05-01T10:00:00Z")),
      track(at("2026-05-02T10:00:00Z"), "hiking"),
      track(at("2026-05-03T10:00:00Z")),
      track(at("2026-05-04T10:00:00Z")),
    ]);

    const res = await list({ actividad: "correr", desde: "2026-05-01", hasta: "2026-05-03" });

    expect(starts(res.body)).toEqual(["2026-05-03T10:00:00.000Z", "2026-05-01T10:00:00.000Z"]);
    expect(res.body.totales.rutas).toBe(2);
  });

  it("Medianoche en la zona de la cuenta: la ruta pertenece al 1 de mayo", async () => {
    await importTracks([track(at("2026-04-30T23:30:00Z"))]);

    expect((await list({ desde: "2026-05-01", hasta: "2026-05-01" })).body.rutas).toHaveLength(1);
    expect((await list({ hasta: "2026-04-30" })).body.rutas).toHaveLength(0);
    expect((await month({ mes: "2026-05" })).body.dias[0].fecha).toBe("2026-05-01");
  });

  it("Cambio de hora: se reciben todas las rutas del día de 25 horas", async () => {
    // El 25 de octubre, en Madrid, va de las 22:00 UTC del 24 a las 23:00 del 25.
    await importTracks(
      ["24T21:59:00", "24T22:00:00", "25T12:00:00", "25T22:30:00", "25T23:00:00"].map((time) =>
        track(at(`2026-10-${time}Z`)),
      ),
    );

    const res = await list({ desde: "2026-10-25", hasta: "2026-10-25" });

    expect(starts(res.body)).toEqual([
      "2026-10-25T22:30:00.000Z",
      "2026-10-25T12:00:00.000Z",
      "2026-10-24T22:00:00.000Z",
    ]);
  });

  it("Cambio de zona horaria: las rutas se reparten según la nueva", async () => {
    await importTracks([track(at("2026-05-01T03:00:00Z"))]);
    const first = { desde: "2026-05-01", hasta: "2026-05-01" };
    expect((await list(first)).body.rutas).toHaveLength(1);

    await zone("America/Mexico_City");

    expect((await list(first)).body.rutas).toHaveLength(0);
    expect((await list({ hasta: "2026-04-30" })).body.rutas).toHaveLength(1);
  });

  it.each([
    [{ desde: "2026-02-30" }, "desde"],
    [{ hasta: "2026-13-01" }, "hasta"],
    [{ desde: "ayer" }, "desde"],
    [{ desde: "0999-01-01" }, "desde"],
    [{ desde: "2026-05-02", hasta: "2026-05-01" }, "hasta"],
    [{ actividad: "volar" }, "actividad"],
  ])("Fechas no válidas: %o responde 400 con el campo", async (query, field) => {
    const res = await list(query as Record<string, string>);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.details.map((d: { field: string }) => d.field)).toEqual([field]);
  });
});

describe("Totales", () => {
  it("Totales de lo filtrado: suman las 60 al pedir la primera página", async () => {
    await sixty();
    await importTracks([track(30 * DAY, "hiking")]);
    const rows = (await c.routes()).filter((r) => r.actividad === "correr");
    const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

    const { rutas, totales } = (await list({ actividad: "correr" })).body;

    expect(rutas).toHaveLength(25);
    expect(totales.rutas).toBe(60);
    expect(totales.distanciaMetros).toBeCloseTo(sum(rows.map((r) => r.distancia)), 6);
    expect(totales.tiempoActivoSegundos).toBe(sum(rows.map((r) => r.tiempo_activo_ms)) / 1000);
    expect(totales.desnivelPositivoMetros).toBeCloseTo(
      sum(rows.map((r) => r.desnivel_positivo)),
      6,
    );
    expect(totales.desnivelPositivoMetros).toBeGreaterThan(0);
  });
});

describe("Consulta del calendario", () => {
  it("Mes con rutas: los dos días con sus sumas y los totales del mes", async () => {
    await importTracks([
      track(at("2026-05-02T08:00:00Z")),
      track(at("2026-05-02T18:00:00Z"), "hiking"),
      track(at("2026-05-20T08:00:00Z")),
      track(at("2026-06-01T08:00:00Z")),
    ]);
    const [first, second, third] = (await c.routes()).map((r) => r.distancia);

    const res = await month({ mes: "2026-05" });

    expect(res.status).toBe(200);
    expect(res.body.mes).toBe("2026-05");
    expect(res.body.dias).toEqual([
      {
        fecha: "2026-05-02",
        rutas: 2,
        actividades: ["correr", "senderismo"],
        distanciaMetros: first! + second!,
      },
      { fecha: "2026-05-20", rutas: 1, actividades: ["correr"], distanciaMetros: third },
    ]);
    expect(res.body.totales.rutas).toBe(3);
  });

  it("Mes sin indicar: el de la ruta más reciente del filtro o el actual", async () => {
    // El reloj de la aplicación está el 1 de mayo de 2026.
    expect((await month()).body.mes).toBe("2026-05");
    await importTracks([
      track(at("2026-07-31T23:00:00Z"), "hiking"),
      track(at("2026-09-10T08:00:00Z")),
    ]);

    expect((await month()).body.mes).toBe("2026-09");
    // En Madrid ya es agosto.
    expect((await month({ actividad: "senderismo" })).body.mes).toBe("2026-08");
    expect((await month({ actividad: "bicicleta" })).body.mes).toBe("2026-05");
  });

  it("Mes vacío: sin días y con los totales a 0", async () => {
    await importTracks([track(0)]);

    const res = await month({ mes: "2025-01" });

    expect(res.body).toEqual({ mes: "2025-01", dias: [], totales: EMPTY });
  });

  it.each(["2026-13", "2026-5", "mayo", "0999-01"])("el mes «%s» responde 400", async (mes) => {
    const res = await month({ mes });

    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe("mes");
  });
});

describe("Miniatura", () => {
  const stored = async () => (await list()).body.rutas[0].miniatura as number[] | null;

  it("Miniatura de una ruta: conserva las proporciones y no lleva coordenadas", async () => {
    await c.results(jsonFile(line()));

    const shape = (await stored())!;

    expect(shape.length).toBeLessThanOrEqual(402);
    // Una recta hacia el norte: vertical y centrada.
    expect(shape.filter((_, i) => i % 2 === 0).every((x) => x === 500)).toBe(true);
    expect([shape[1], shape.at(-1)]).toEqual([1000, 0]);
    expect(shape.every((v) => Number.isInteger(v) && v >= 0 && v <= 1000)).toBe(true);
  });

  it("Miniatura al reemplazar: es la del nuevo recorrido", async () => {
    const [first] = await c.results(jsonFile(line()));
    const before = await stored();
    // Ida y vuelta: acaba donde empezó.
    const points = line().map((p) => ({ ...p, north: p.at < 30 ? p.north : 120 - p.north }));

    await c.results(jsonFile(points), { replace: first!.ruta!.id });

    expect(await stored()).not.toEqual(before);
    expect((await stored())!.slice(-2)).toEqual([500, 1000]);
  });

  it("Ruta sin forma: se importa y queda sin miniatura", async () => {
    const [result] = await c.results(jsonFile(line().map((p) => ({ ...p, north: 0 }))));

    expect(result!.estado).toBe("importada");
    expect(await stored()).toBeNull();
  });
});

describe("Privacidad del historial", () => {
  it("Rutas de otra cuenta: la administradora solo recibe las suyas", async () => {
    await importTracks([track(0), track(HOUR)]);
    await importTracks([track(2 * HOUR)], c.cookies.admin);

    const res = await list({}, c.cookies.admin);
    const days = await month({ mes: "2026-05" }, c.cookies.admin);

    expect(starts(res.body)).toEqual(["2026-05-01T10:00:00.000Z"]);
    expect(res.body.totales.rutas).toBe(1);
    expect(days.body.totales.rutas).toBe(1);
    expect(days.body.dias).toMatchObject([{ fecha: "2026-05-01", rutas: 1 }]);
    expect((await list({}, c.cookies.berta)).body.totales).toEqual(EMPTY);
    // Ni con la referencia de página de otra cuenta.
    const cursor = Buffer.from(`${BASE + DAY * 1000}.4000000`).toString("base64url");
    expect((await list({ cursor }, c.cookies.berta)).body.rutas).toEqual([]);
  });
});

const year = (query?: Record<string, string>, cookie?: string) =>
  get("/rutas/calendario/anual", query, cookie);

describe("Consulta del calendario anual", () => {
  it("Año con rutas: el 1 de enero y el 31 de diciembre con sus sumas y los totales", async () => {
    await importTracks([
      // Las 00:30 del 1 de enero y las 23:30 del 31 de diciembre en Madrid.
      track(at("2025-12-31T23:30:00Z")),
      track(at("2026-12-31T22:30:00Z"), "hiking"),
      track(at("2025-12-31T22:30:00Z")),
      track(at("2026-12-31T23:30:00Z")),
    ]);
    const distances = (await c.routes()).map((r) => r.distancia);

    const res = await year({ anio: "2026" });

    expect(res.status).toBe(200);
    expect(res.body.anio).toBe("2026");
    expect(res.body.dias).toEqual([
      { fecha: "2026-01-01", rutas: 1, actividades: ["correr"], distanciaMetros: distances[0] },
      {
        fecha: "2026-12-31",
        rutas: 1,
        actividades: ["senderismo"],
        distanciaMetros: distances[1],
      },
    ]);
    expect(res.body.totales).toMatchObject({ rutas: 2, tiempoActivoSegundos: 120 });
  });

  it("Año sin indicar: el de la ruta más reciente del filtro o el actual", async () => {
    // El reloj de la aplicación está el 1 de mayo de 2026.
    expect((await year()).body).toEqual({ anio: "2026", dias: [], totales: EMPTY });
    await importTracks([
      track(at("2023-12-31T23:30:00Z"), "hiking"),
      track(at("2025-09-10T08:00:00Z")),
    ]);

    expect((await year()).body.anio).toBe("2025");
    // En Madrid ya es 2024.
    expect((await year({ actividad: "senderismo" })).body.anio).toBe("2024");
    expect((await year({ actividad: "bicicleta" })).body.anio).toBe("2026");
  });

  it.each(["26", "0999", "20260", "dos mil", ""])(
    "Año no válido: «%s» responde 400",
    async (anio) => {
      const res = await year({ anio });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
      expect(res.body.error.details[0].field).toBe("anio");
    },
  );

  it("Calendario anual de otra cuenta: solo los propios y sin la papelera", async () => {
    await importTracks([track(at("2026-03-01T10:00:00Z"))]);
    await importTracks(
      [track(at("2026-04-01T10:00:00Z")), track(at("2026-04-02T10:00:00Z"))],
      c.cookies.admin,
    );
    const [, , trashed] = await c.routes();
    await c.t.db
      .updateTable("rutas")
      .set({ eliminada_en: c.t.now() })
      .where("id", "=", trashed!.id)
      .execute();

    const res = await year({ anio: "2026" }, c.cookies.admin);

    expect(res.body.dias.map((d: { fecha: string }) => d.fecha)).toEqual(["2026-04-01"]);
    expect(res.body.totales.rutas).toBe(1);
    expect((await year({ anio: "2026" }, "")).status).toBe(401);
  });
});
