import { createServer, get } from "node:http";
import { describe, expect, it } from "vitest";
import type { TrackPoint } from "../../src/calculations/types.ts";
import { baseName } from "../../src/exports/filename.ts";
import { decimal, gpxBlocks } from "../../src/exports/gpx.ts";
import { jsonBlocks } from "../../src/exports/json.ts";
import { type ExportedRoute, isoInstant, routeIdentifier } from "../../src/exports/model.ts";
import { writeBlocks } from "../../src/exports/stream.ts";
import { parseFile } from "../../src/imports/file.ts";

const BASE = Date.parse("2026-05-01T08:00:00.000Z") * 1000;

const point = (i: number, overrides: Partial<TrackPoint> = {}): TrackPoint => ({
  lat: 41 + i / 10_000,
  lon: -0.3,
  time: BASE + i * 1_000_000,
  altitude: 500.123456,
  accuracy: null,
  speed: null,
  bearing: null,
  segment: 0,
  ...overrides,
});

function route(overrides: Partial<ExportedRoute> = {}): ExportedRoute {
  const points = overrides.points ?? [
    point(0),
    point(1, { accuracy: 90, speed: 2.5, bearing: 10 }),
    point(2, { altitude: null, time: BASE + 2_000_123 }),
    point(120, { segment: 1 }),
    point(121, { segment: 1, lat: 1e-7, lon: -1.5e-8 }),
  ];
  return {
    appId: null,
    name: null,
    notes: null,
    tags: [],
    activity: "senderismo",
    start: points[0]!.time,
    end: points[points.length - 1]!.time,
    activeTimeMs: 3999,
    points,
    ...overrides,
  };
}

const gpxOf = (data: ExportedRoute) => [...gpxBlocks(data, "Europe/Madrid")].join("");
const jsonOf = (data: ExportedRoute) => [...jsonBlocks(data)].join("");

/** Como lo lee el importador, que es estricto con el XML. */
const read = (text: string) => parseFile(Buffer.from(text)).routes[0]!;

describe("Descarga en GPX", () => {
  it("GPX completo: 1.1, todos los puntos, un segmento por tramo y el tipo de la app", () => {
    const data = route();

    const text = gpxOf(data);

    expect(text).toContain('<gpx version="1.1" creator="TolochaTracks-web"');
    expect(text.match(/<trkseg>/g)).toHaveLength(2);
    expect(text.match(/<trkpt /g)).toHaveLength(5);
    expect(text).toContain("<type>hiking</type>");
    expect(text).toContain("<name>Senderismo · 1 may 2026 · 10:00</name>");
    // Sin nombre propio, la traza no lleva ninguno.
    expect(text).not.toMatch(/<trk>\s*<name>/);
    expect(text).toContain("<ele>500.123456</ele>");
    expect(text).toContain("<time>2026-05-01T08:00:02.000123Z</time>");
    expect(text).toContain('lat="0.0000001" lon="-0.000000015"');
    expect(text).not.toMatch(/lat="[^"]*e/);
    const imported = read(text).route!;
    expect(imported.points.map((p) => [p.lat, p.lon, p.time, p.altitude, p.segment])).toEqual(
      data.points.map((p) => [p.lat, p.lon, p.time, p.altitude, p.segment]),
    );
  });

  it("Nombre con caracteres especiales: el GPX sigue siendo válido", () => {
    const name = "Ruta <b> & \"c\" 'd' \u0000\u0008\u001f\ud800\uffff 🌲\r\nfin";

    const text = gpxOf(route({ name }));

    expect(text).toContain("&lt;b&gt; &amp; &quot;c&quot; &apos;d&apos;");
    // Al importar, un nombre pierde los caracteres de control; el salto pasa a espacio.
    expect(read(text).name).toBe("Ruta <b> & \"c\" 'd'  🌲 fin");
  });

  it("los números muy pequeños o grandes se escriben sin exponente", () => {
    expect([1.25e-7, -3e-10, 1e21, 0, -0.5].map(decimal)).toEqual([
      "0.000000125",
      "-0.0000000003",
      "1000000000000000000000",
      "0",
      "-0.5",
    ]);
  });
});

describe("Descarga en JSON", () => {
  it("JSON de una ruta importada desde GPX: identificador estable y se puede importar", () => {
    const data = route();

    const text = jsonOf(data);

    expect(jsonOf(route())).toBe(text);
    const json = JSON.parse(text) as Record<string, unknown>;
    expect(json).toMatchObject({ formato: 3, actividad: "senderismo", duracionSegundos: 3 });
    expect(json.id).toMatch(/^web-[0-9a-f]{16}$/);
    expect(routeIdentifier(route({ points: [point(0), point(9)] }))).not.toBe(json.id);
    expect(routeIdentifier(route({ appId: "de-la-app" }))).toBe("de-la-app");
    expect(read(text).route!.points).toEqual(data.points);
  });

  it("escribe por bloques sin perder ni repetir puntos", () => {
    const points = Array.from({ length: 12_001 }, (_, i) => point(i));
    const data = route({ points });

    expect([...jsonBlocks(data)]).toHaveLength(5);
    expect((JSON.parse(jsonOf(data)) as { puntos: unknown[] }).puntos).toHaveLength(12_001);
    expect(gpxOf(data).match(/<trkpt /g)).toHaveLength(12_001);
    expect(isoInstant(-1)).toBe("1969-12-31T23:59:59.999999Z");
  });
});

describe("Archivos de descarga seguros", () => {
  it("Nombre del archivo: patrón de la app, solo con caracteres seguros", () => {
    const name = baseName(
      new Date("2026-04-30T22:05:00.000Z"),
      "Europe/Madrid",
      "correr",
      ' Peña ../á b\\c"\r\n<ñ> ',
    );

    expect(name).toBe("tolochatracks_20260501_0005_correr_Pena-..-a-b-c-n");
    expect(name).toMatch(/^tolochatracks_\d{8}_\d{4}_[a-z]+_[A-Za-z0-9._-]*$/);
  });
});

describe("Descargas grandes", () => {
  it("si el cliente se va a mitad, deja de generar el archivo", async () => {
    let generated = 0;
    const TOTAL = 2000;
    function* blocks() {
      for (; generated < TOTAL; generated++) yield "x".repeat(64 * 1024);
    }
    let finished!: () => void;
    const written = new Promise<void>((resolve) => (finished = resolve));
    const server = createServer((_req, res) => void writeBlocks(res, blocks()).then(finished));
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as { port: number };

    const request = get({ host: "127.0.0.1", port }, (res) => {
      res.once("data", () => request.destroy());
    });
    request.on("error", () => {});
    await written;
    server.close();

    expect(generated).toBeLessThan(TOTAL);
  });
});
