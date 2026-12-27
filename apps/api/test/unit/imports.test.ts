import { describe, expect, it } from "vitest";
import { activityFromType } from "../../src/imports/gpx.ts";
import { parseFile } from "../../src/imports/file.ts";
import type { ParsedRoute } from "../../src/imports/model.ts";
import { parseInstant } from "../../src/imports/time.ts";
import {
  BASE,
  gpx,
  gpxFile,
  instant,
  jsonFile,
  jsonRoute,
  line,
  trackXml,
} from "../fixtures/tracks.ts";

const only = (file: Buffer): ParsedRoute => parseFile(file).routes[0]!;
const routeOf = (file: Buffer) => only(file).route!;
const segments = (file: Buffer) => routeOf(file).points.map((point) => point.segment);
const code = (file: Buffer) => {
  try {
    parseFile(file);
  } catch (error) {
    return (error as { code: string }).code;
  }
  return "sin error";
};
const at = (...times: number[]) => times.map((time, i) => ({ at: time, north: i * 10 }));
const BOM = Buffer.from([0xef, 0xbb, 0xbf]);
const DAYS = 86_400;

describe("Formato del archivo", () => {
  it("Formato por contenido: se reconoce sin contar la marca BOM ni los espacios", () => {
    expect(parseFile(Buffer.concat([BOM, jsonFile()])).origin).toBe("json");
    expect(parseFile(Buffer.from(`  \r\n\t${jsonFile().toString()}`)).origin).toBe("json");
    expect(parseFile(Buffer.concat([BOM, gpxFile()])).origin).toBe("gpx");
    const utf16 = Buffer.from(`\ufeff${gpx().replace("UTF-8", "UTF-16")}`, "utf16le");
    expect(parseFile(utf16).origin).toBe("gpx");
    expect(parseFile(Buffer.from(utf16).swap16()).origin).toBe("gpx");
  });

  it("respeta la codificación que declara el XML", () => {
    const text = gpx([{ name: "Peña", segments: [line()] }]).replace("UTF-8", "ISO-8859-1");

    expect(only(Buffer.from(text, "latin1")).name).toBe("Peña");
    expect(code(Buffer.from(text.replace("ISO-8859-1", "inventada-9")))).toBe("UNREADABLE_FILE");
  });

  it.each([
    ["vacío", ""],
    ["solo la marca BOM y espacios", "\ufeff  \n"],
    ["texto", "nombre;lat;lon"],
    ["una lista JSON", "[1, 2]"],
    ["un JSON sin puntos", '{"formato": 3, "id": "a"}'],
    ["otro XML", '<?xml version="1.0"?><kml></kml>'],
  ])("Formato no admitido: %s", (_name, content) => {
    expect(code(Buffer.from(content))).toBe("UNSUPPORTED_FILE");
  });

  it.each([
    ["JSON cortado", jsonFile().subarray(0, 100)],
    ["GPX cortado", gpxFile().subarray(0, 300)],
    ["XML mal formado", Buffer.from("<gpx><trk></gpx>")],
    ["UTF-8 inválido", Buffer.from('{"id":"\xff\xfe"}', "latin1")],
    ["XML demasiado anidado", Buffer.from(`<gpx>${"<a>".repeat(200_000)}`)],
  ])("Archivo dañado: %s", (_name, content) => {
    expect(code(content)).toBe("UNREADABLE_FILE");
  });

  it("Entidades en el XML: se rechaza sin expandirlas ni leer archivos", () => {
    for (const declaration of [
      '<!ENTITY nombre "expandida">',
      '<!ENTITY nombre SYSTEM "file:///etc/passwd">',
    ]) {
      const text = gpx([{ name: "&nombre;", segments: [line()] }]).replace(
        "<gpx",
        `<!DOCTYPE gpx [${declaration}]><gpx`,
      );

      expect(code(Buffer.from(text))).toBe("UNREADABLE_FILE");
    }
  });

  it("GPX sin tracks: solo puntos de interés y rutas planificadas", () => {
    const text = gpx([]).replace(
      "</gpx>",
      '<wpt lat="41" lon="0"/><rte><rtept lat="41" lon="0"/></rte></gpx>',
    );

    expect(code(Buffer.from(text))).toBe("NO_TRACKS");
  });

  it("admite GPX 1.0 y prefijos, e ignora extensiones", () => {
    expect(routeOf(gpxFile(undefined, { version: "1.0" })).points).toHaveLength(61);
    const prefixed = gpx()
      .replace(/<(\/?)(gpx|trk|trkseg|trkpt|ele|time|type)\b/g, "<$1g:$2")
      .replace("xmlns=", "xmlns:g=")
      .replace("</g:ele>", "</g:ele><g:extensions><g:speed>9</g:speed></g:extensions>");

    const route = routeOf(Buffer.from(prefixed));

    expect(route.points).toHaveLength(61);
    expect(route.activity).toBe("correr");
    expect(route.points[0]!.speed).toBeNull();
  });
});

describe("Rutas no válidas", () => {
  it("Ruta sin finalizar: se indica que no está terminada", () => {
    expect(only(jsonFile(line(), { fin: undefined })).rejection).toEqual({
      codigo: "UNFINISHED_ROUTE",
      mensaje: expect.stringContaining("no está terminada"),
    });
  });

  it("Formato posterior: se pide actualizar, antes de mirar lo demás", () => {
    for (const file of [jsonFile(line(), { formato: 4 }), Buffer.from('{"formato": 4}')]) {
      expect(only(file).rejection).toEqual({
        codigo: "NEWER_FORMAT",
        mensaje: expect.stringContaining("actualiza TolochaTracks-web"),
      });
    }
  });

  it.each([
    [{ id: undefined }, "identificador"],
    [{ id: "" }, "identificador"],
    [{ id: "x".repeat(101) }, "identificador"],
    [{ inicio: undefined }, "hora de inicio"],
    [{ inicio: "ayer" }, "hora de inicio"],
  ])("Sin identificador o inicio: %o", (overrides, missing) => {
    expect(only(jsonFile(line(), overrides)).rejection).toEqual({
      codigo: "INVALID_ROUTE",
      mensaje: expect.stringContaining(missing),
    });
  });

  it("GPX sin fechas: ningún punto del track tiene hora", () => {
    expect(only(gpxFile([{ segments: [line()], timeless: true }])).rejection?.codigo).toBe(
      "NO_TIMES",
    );
  });

  it("Puntos insuficientes: un solo punto válido", () => {
    for (const file of [
      jsonFile(line(1)),
      gpxFile([{ segments: [line(1)] }]),
      jsonFile([]),
      gpxFile([{ segments: [] }]),
    ]) {
      expect(only(file).rejection).toEqual({
        codigo: "TOO_FEW_POINTS",
        mensaje: expect.stringContaining("al menos 2"),
      });
    }
  });

  it("Duración imposible: más de 90 días entre extremos o de tiempo activo", () => {
    const tooLong = [
      gpxFile([{ segments: [at(0, 90 * DAYS + 1)] }]),
      jsonFile(at(0, 60), { inicio: instant(-91 * DAYS) }),
      jsonFile(at(0, 60), { fin: instant(91 * DAYS) }),
      jsonFile(at(0, 60), { duracionSegundos: 90 * DAYS + 1 }),
    ];
    for (const file of tooLong) expect(only(file).rejection?.codigo).toBe("TOO_LONG");
    expect(only(gpxFile([{ segments: [at(0, 90 * DAYS)] }])).rejection).toBeUndefined();
  });

  it("Puntos descartados: sin hora o coordenadas válidas, y se cuentan", () => {
    const data = jsonRoute(line(5));
    data.puntos.push(
      { lat: 91, lon: 0, t: instant(10) },
      { lat: 41, lon: 181, t: instant(11) },
      { lat: 41, lon: 0, t: "nunca" },
      "no es un punto" as never,
    );

    const parsed = only(Buffer.from(JSON.stringify(data)));

    expect(parsed.discarded).toBe(4);
    expect(parsed.route!.points).toHaveLength(5);
    const track = gpxFile([{ segments: [line(5)] }])
      .toString()
      .replace(/<time>[^<]*<\/time>/, "");
    expect(only(Buffer.from(track)).discarded).toBe(1);
  });
});

describe("Lectura del JSON", () => {
  it("admite números como texto, ordena por hora e ignora altitudes imposibles", () => {
    const data = jsonRoute(line(3), { actividad: "volar" });
    data.puntos.reverse();
    Object.assign(data.puntos[0]!, { lat: "41.5", alt: 2e5, prec: "NaN", vel: "1e3" });

    const route = routeOf(Buffer.from(JSON.stringify(data)));

    expect(route.activity).toBe("otras");
    expect(route.points.at(-1)).toMatchObject({
      lat: 41.5,
      altitude: null,
      accuracy: null,
      speed: 1000,
      time: (BASE + 2000) * 1000,
    });
  });

  it("conserva los microsegundos y toma como UTC una hora sin zona", () => {
    expect(parseInstant("2026-05-01T08:00:00.123456Z")).toBe(BASE * 1000 + 123_456);
    expect(parseInstant("2026-05-01 08:00:00")).toBe(BASE * 1000);
    expect(parseInstant("2026-05-01T10:00:00+02:00")).toBe(BASE * 1000);
    expect(parseInstant("0099-05-01T08:00:00Z")).toBeNull();
    expect(parseInstant("9999-05-01T08:00:00Z")).toBeNull();
    expect(parseInstant(5)).toBeNull();
  });
});

describe("Pausas", () => {
  it("Pausas en un GPX: cambiar de segmento o un hueco de más de 60 s abre un tramo", () => {
    const file = gpxFile([{ segments: [at(0, 10), at(20, 30, 91, 100)] }]);

    expect(segments(file)).toEqual([0, 0, 1, 1, 2, 2]);
    expect(routeOf(file).activeTime).toBe((10 + 10 + 9) * 1_000_000);
  });

  it("Hueco de 60 segundos: siguen en el mismo tramo", () => {
    const file = gpxFile([{ segments: [at(0, 60, 120.001)] }]);

    expect(segments(file)).toEqual([0, 0, 1]);
    expect(routeOf(file).activeTime).toBe(60_000_000);
  });

  it("JSON de formato 3: se respetan los tramos y el tiempo activo declarados", () => {
    const points = [{ at: 0, north: 0 }, { at: 200, north: 5 }, { at: 201, north: 9, seg: 2 }];
    const file = jsonFile(points, { duracionSegundos: 42 });

    expect(segments(file)).toEqual([0, 0, 2]);
    expect(routeOf(file).activeTime).toBe(42_000_000);
  });

  it("JSON de formato anterior: los tramos se deducen de los huecos de más de 60 s", () => {
    for (const formato of [2, undefined, "3"]) {
      const file = jsonFile(at(0, 60, 121, 122), { formato });

      expect(segments(file)).toEqual([0, 0, 1, 1]);
    }
  });
});

describe("Actividad y nombre", () => {
  it("Actividad reconocida: trail_running es correr", () => {
    expect(routeOf(gpxFile([{ type: "trail_running", segments: [line()] }])).activity).toBe(
      "correr",
    );
    for (const [type, activity] of [
      ["Trail Running", "correr"],
      ["casual-walking", "caminar"],
      ["HIKING", "senderismo"],
      ["gravel_cycling", "bicicleta"],
    ]) {
      expect(activityFromType(type!)).toBe(activity);
    }
  });

  it("Actividad desconocida: sin tipo o con uno desconocido es «otras»", () => {
    for (const type of [undefined, "kayaking", "9"]) {
      expect(routeOf(gpxFile([{ type, segments: [line()] }])).activity).toBe("otras");
    }
    expect(routeOf(jsonFile(line(), { actividad: undefined })).activity).toBe("otras");
  });

  it("Nombre del track: un GPX de otro programa lo conserva, hasta 200 caracteres", () => {
    expect(routeOf(gpxFile([{ name: "Vuelta al embalse", segments: [line()] }])).name).toBe(
      "Vuelta al embalse",
    );
    const cdata = gpx([{ name: "<![CDATA[Ríos & <sendas>]]>", segments: [line()] }]);
    expect(routeOf(Buffer.from(cdata)).name).toBe("Ríos & <sendas>");
    expect(routeOf(gpxFile([{ name: "🌲".repeat(250), segments: [line()] }])).name).toBe(
      "🌲".repeat(200),
    );
  });

  it("Nombre automático de la app: la ruta queda sin nombre propio", () => {
    const text = gpx([{ name: "Correr · 1 may 2026", segments: [line()] }], {
      creator: "TolochaTracks",
    });

    expect(routeOf(Buffer.from(text)).name).toBeNull();
  });

  it("cada track se acepta o se rechaza por separado, en el orden del archivo", () => {
    const tracks = trackXml({ segments: [line()] }) + trackXml({ segments: [line(1)] });
    const { routes } = parseFile(Buffer.from(gpx([]).replace("</gpx>", `${tracks}</gpx>`)));

    expect(routes.map((route) => route.rejection?.codigo)).toEqual([undefined, "TOO_FEW_POINTS"]);
  });
});
