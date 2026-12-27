import { get as httpGet } from "node:http";
import type { AddressInfo } from "node:net";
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

const imported = async (file: Buffer, cookie = c.cookies.ana) =>
  (await c.results(file, { cookie }))[0]!.ruta!.id;

type Format = "gpx" | "json" | "original";

/** El archivo, siempre en bytes. */
const download = (id: number, format: Format, cookie = c.cookies.ana) =>
  request(c.t.server)
    .get(`/api/v1/rutas/${id}/${format}`)
    .set("Cookie", cookie)
    .buffer(true)
    .parse((res, done) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("end", () => done(null, Buffer.concat(chunks)));
    });

const file = async (id: number, format: Format, cookie?: string) => {
  const res = await download(id, format, cookie);
  expect(res.status).toBe(200);
  return res.body as Buffer;
};

/** Todo lo que es del recorrido; lo demás es de cada importación. */
async function figures(id: number) {
  const row = (await c.routes()).find((r) => r.id === id)!;
  const own = ["id", "cuenta_id", "original_id", "trazado_id", "importada_en", "origen", "app_id"];
  return Object.fromEntries(Object.entries(row).filter(([column]) => !own.includes(column)));
}

/** Una ruta con pausa, decimales largos y un punto que no cuenta. */
const rich = () => {
  const points = line(301, 1.7, 1.0000007).map((p, i) => ({
    ...p,
    north: p.north + (i % 3) * 0.123,
    alt: 500 + Math.sin(i / 20) * 40 + i / 7,
    ...(i === 100 ? { prec: 90 } : {}),
    ...(i > 150 ? { seg: 1, at: p.at + 300 } : {}),
  }));
  return jsonFile(points, { actividad: "senderismo", duracionSegundos: 300 });
};

const richGpx = () =>
  Buffer.from(
    gpx([
      {
        name: "Ruta &lt;de&gt; la umbría &amp; el pinar",
        type: "hiking",
        segments: [line(151, 1.7, 1.0000007), line(151, 1.7, 1.0000007, 500)],
      },
    ]),
  );

describe("API versionada", () => {
  it("Descarga de un archivo: con su tipo y, si la ruta no existe, un error en JSON", async () => {
    const id = await imported(jsonFile());

    const res = await download(id, "gpx");

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("application/gpx+xml");
    expect(res.headers["content-disposition"]).toBe(
      'attachment; filename="tolochatracks_20260501_1000_correr_ficticia-1.gpx"',
    );
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["cache-control"]).toBe("no-store");
    for (const format of ["gpx", "json", "original"] as const) {
      const missing = await request(c.t.server)
        .get(`/api/v1/rutas/${id + 1000}/${format}`)
        .set("Cookie", c.cookies.ana);
      expect(missing.status).toBe(404);
      expect(missing.type).toBe("application/json");
      expect(missing.body.error.code).toBe("NOT_FOUND");
    }
  });

  it("documenta el tipo de cada descarga", async () => {
    const { body } = await request(c.t.server).get("/api/v1/openapi.json");
    const types = (format: string) =>
      Object.keys(body.paths[`/api/v1/rutas/{id}/${format}`].get.responses["200"].content);

    expect(types("gpx")).toEqual(["application/gpx+xml"]);
    expect(types("json")).toEqual(["application/json"]);
    expect(types("original")).toEqual(["application/gpx+xml", "application/json"]);
  });
});

describe("Volver a importar una descarga", () => {
  it("Volver a importar el GPX: mismo nombre, actividad y cifras en otra cuenta", async () => {
    const id = await imported(richGpx());

    const copy = await imported(await file(id, "gpx"), c.cookies.berta);

    expect(await figures(copy)).toEqual(await figures(id));
    expect((await figures(copy)).nombre).toBe("Ruta <de> la umbría & el pinar");
  });

  it("Volver a importar el JSON: mismo identificador, puntos y cifras en otra cuenta", async () => {
    const id = await imported(rich());

    const copy = await imported(await file(id, "json"), c.cookies.berta);

    expect(await figures(copy)).toEqual(await figures(id));
    const [first, second] = await c.routes();
    expect(second!.app_id).toBe(first!.app_id);
    expect((await file(copy, "json", c.cookies.berta)).toString()).toBe(
      (await file(id, "json")).toString(),
    );
  });

  it("JSON de una ruta importada desde GPX: mismo identificador dos veces", async () => {
    const id = await imported(richGpx());

    const first = await file(id, "json");
    const second = await file(id, "json");

    expect(second.equals(first)).toBe(true);
    expect(JSON.parse(first.toString()).id).toMatch(/^web-[0-9a-f]{16}$/);
    expect((await c.results(first, { cookie: c.cookies.berta }))[0]!.estado).toBe("importada");
  });
});

describe("Datos personales en las descargas", () => {
  const personal = {
    nombre: "Senda",
    notas: "Primera línea\n<con> & sombra",
    etiquetas: ["Monte", "Verano"],
  };
  const edit = (id: number, body: object) =>
    request(c.t.server).patch(`/api/v1/rutas/${id}`).set("Cookie", c.cookies.ana).send(body);

  it("Notas y etiquetas en el GPX: en la descripción y las palabras clave, en su orden", async () => {
    const id = await imported(jsonFile());
    await edit(id, personal).expect(200);

    const text = (await file(id, "gpx")).toString();

    // El orden que exige el esquema GPX 1.1.
    expect(text).toMatch(
      /<metadata>\s*<name>[^<]*<\/name>\s*<time>[^<]*<\/time>\s*<keywords>Monte,Verano<\/keywords>\s*<\/metadata>/,
    );
    expect(text).toContain(
      "<name>Senda</name>\n    <desc>Primera línea\n&lt;con&gt; &amp; sombra</desc>\n    <type>running</type>",
    );
    expect((await c.results(Buffer.from(text), { cookie: c.cookies.berta }))[0]!.estado).toBe(
      "importada",
    );
  });

  it("Ruta sin datos personales en GPX: sin descripción ni palabras clave", async () => {
    const id = await imported(jsonFile());

    const text = (await file(id, "gpx")).toString();

    expect(text).not.toMatch(/<desc>|<keywords>/);
  });

  it("Datos personales de ida y vuelta: los mismos datos y cifras en otra cuenta", async () => {
    const id = await imported(rich());
    await edit(id, { ...personal, actividad: "bicicleta" }).expect(200);

    const [copy] = await c.results(await file(id, "json"), { cookie: c.cookies.berta });

    // La marca de corregida no viaja: en la otra cuenta es la actividad del archivo.
    const own = async (route: number) => ({ ...(await figures(route)), actividad_corregida: 0 });
    expect(await own(copy!.ruta!.id)).toEqual(await own(id));
    const res = await c.statistics(copy!.ruta!.id, {}, c.cookies.berta);
    expect(res.body.ruta).toMatchObject({ nombre: "Senda", notas: personal.notas });
    expect(res.body.ruta.etiquetas.map((t: { nombre: string }) => t.nombre)).toEqual(
      personal.etiquetas,
    );
  });

  it("Compatible con la app: los campos de siempre, formato 3 y los datos como añadidos", async () => {
    const id = await imported(jsonFile());
    const plain = JSON.parse((await file(id, "json")).toString()) as object;
    await edit(id, personal).expect(200);

    const full = JSON.parse((await file(id, "json")).toString()) as Record<string, unknown>;

    const app = ["actividad", "duracionSegundos", "exportada", "fin", "formato", "id", "inicio"];
    expect(Object.keys(plain).sort()).toEqual([...app, "puntos"].sort());
    expect(Object.keys(full).sort()).toEqual(
      [...app, "puntos", "nombre", "notas", "etiquetas"].sort(),
    );
    expect(full).toMatchObject({ ...plain, ...personal, formato: 3 });
  });
});

describe("Descarga del original", () => {
  it.each([
    ["GPX", richGpx(), "application/gpx+xml", ".gpx"],
    ["JSON", rich(), "application/json", ".json"],
    ["UTF-16", Buffer.from(`\ufeff${gpx()}`, "utf16le"), "application/gpx+xml", ".gpx"],
  ])("Original idéntico: %s byte a byte", async (_name, content, type, extension) => {
    const id = await imported(content);

    const res = await download(id, "original");

    expect((res.body as Buffer).equals(content)).toBe(true);
    expect(res.headers["content-type"]).toBe(type);
    expect(res.headers["content-disposition"]).toMatch(
      new RegExp(`^attachment; filename="tolochatracks_[A-Za-z0-9._-]+_original\\${extension}"$`),
    );
  });

  it("Original con contenido activo: se descarga como adjunto, sin interpretarlo", async () => {
    const content = Buffer.from(
      gpx().replace("<trk>", "<!-- <script>alert(1)</script> --><trk>"),
    );
    const id = await imported(content);

    const res = await download(id, "original");

    expect(res.headers["content-disposition"]).toMatch(/^attachment; /);
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["content-type"]).toBe("application/gpx+xml");
    expect((res.body as Buffer).equals(content)).toBe(true);
  });
});

describe("Privacidad de las descargas", () => {
  it("Descargar una ruta ajena: 404 en las tres, también como administrador", async () => {
    const id = await imported(jsonFile());

    for (const cookie of [c.cookies.berta, c.cookies.admin]) {
      for (const format of ["gpx", "json", "original"] as const) {
        const res = await request(c.t.server)
          .get(`/api/v1/rutas/${id}/${format}`)
          .set("Cookie", cookie);

        expect(res.status).toBe(404);
        expect(res.body.error.code).toBe("NOT_FOUND");
      }
    }
  });
});

describe("Descargas grandes", () => {
  /** La mayor ruta que cabe en un archivo: puntos con lo mínimo, un segundo entre ellos. */
  function largest() {
    const head = "<gpx><trk><trkseg>";
    const tail = "</trkseg></trk></gpx>";
    const parts: string[] = [];
    let size = head.length + tail.length;
    for (let i = 0; ; i++) {
      const next = `<trkpt lat="${lat(i * 2)}" lon="${LON}"><time>${new Date(BASE + i * 1000).toISOString()}</time></trkpt>`;
      size += next.length;
      if (size > MAX_FILE_BYTES) break;
      parts.push(next);
    }
    return { file: Buffer.from(head + parts.join("") + tail), points: parts.length };
  }

  it("Descarga de la ruta máxima: el estado responde en menos de 5 segundos", async () => {
    const { file: content, points } = largest();
    const id = await imported(content);

    for (const format of ["gpx", "json"] as const) {
      const delay = monitorEventLoopDelay({ resolution: 20 });
      delay.enable();
      let slowest = 0;
      let done = false;
      const pending = download(id, format).then((res) => {
        done = true;
        return res;
      });
      while (!done) {
        const started = performance.now();
        expect((await request(c.t.server).get("/api/v1/health")).status).toBe(200);
        slowest = Math.max(slowest, performance.now() - started);
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      delay.disable();
      const body = (await pending).body as Buffer;
      slowest = Math.max(slowest, delay.max / 1e6);
      console.info(`${format}: ${points} puntos, espera máxima ${Math.round(slowest)} ms`);
      expect(slowest).toBeLessThan(5000);
      const text = body.toString();
      expect(text.match(format === "gpx" ? /<trkpt /g : /"lat":/g)).toHaveLength(points);
    }
  });

  it("Trazado enorme: la ruta máxima da como máximo 20.000 puntos", async () => {
    const id = await imported(largest().file);

    const res = await request(c.t.server)
      .get(`/api/v1/rutas/${id}/trazado`)
      .set("Cookie", c.cookies.ana);

    expect(res.status).toBe(200);
    expect(res.body.tramos.flat().length).toBeLessThanOrEqual(20_000);
  });

  it("si el cliente se va a mitad, la aplicación sigue atendiendo sin errores", async () => {
    const id = await imported(largest().file);
    c.t.lines.length = 0;
    const { port } = c.t.server.address() as AddressInfo;

    await new Promise<void>((resolve) => {
      const pending = httpGet(
        { host: "127.0.0.1", port, path: `/api/v1/rutas/${id}/gpx`, headers: { Cookie: c.cookies.ana } },
        (res) => res.once("data", () => pending.destroy()),
      );
      pending.on("error", () => {});
      pending.on("close", () => resolve());
    });
    await new Promise((resolve) => setTimeout(resolve, 200));

    expect((await request(c.t.server).get("/api/v1/health")).status).toBe(200);
    expect(c.t.lines).toEqual([]);
  });
});
