import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { TRASH_MS } from "../../src/tracks/scope.ts";
import { gpxFile, jsonFile, line } from "../fixtures/tracks.ts";
import { type OrganizeContext, organizeContext } from "./organize.helpers.ts";

let c: OrganizeContext;

beforeAll(async () => {
  c = await organizeContext();
});
afterAll(() => c.t.close());
beforeEach(() => c.reset());

const gpx = () => gpxFile([{ type: "walking", segments: [line()] }]);
/** El mismo recorrido que `gpx`, en JSON. */
const json = (overrides: Record<string, unknown> = {}) => jsonFile(line(), overrides);

async function imported(file: Buffer, cookie?: string) {
  const [result] = await c.results(file, cookie ? { cookie } : {});
  expect(result!.estado).toBe("importada");
  return result!.ruta!.id;
}

async function deleted(file: Buffer) {
  const id = await imported(file);
  await c.trash([id]).expect(204);
  return id;
}

const everything = async () => ({
  rutas: await c.routes(),
  archivos: await c.files(),
  etiquetas: await c.tags(),
});

describe("Rutas de la papelera al importar", () => {
  it.each([
    ["JSON", json()],
    ["GPX", gpx()],
  ])("Importar una ruta borrada (%s): «papelera», sin cambiar nada", async (_, file) => {
    const id = await deleted(file);
    const before = await everything();

    const [result] = await c.results(file);

    expect(result).toMatchObject({
      estado: "papelera",
      reemplazable: false,
      ruta: { id },
      motivo: { codigo: "IN_TRASH" },
    });
    expect(await everything()).toEqual(before);
  });

  it("JSON de una ruta borrada que venía de un GPX: no se reemplaza sola", async () => {
    const id = await deleted(gpx());
    const before = await everything();

    const [result] = await c.results(json());

    expect(result).toMatchObject({ estado: "papelera", ruta: { id } });
    expect(await everything()).toEqual(before);
  });

  it("Coincide con una visible y otra borrada: repetida, la del historial", async () => {
    await deleted(gpx());
    // La API no deja tener las dos: se copia la borrada como visible.
    const [source] = await c.routes();
    const { insertId } = await c.t.db
      .insertInto("rutas")
      .values({ ...source!, id: undefined, eliminada_en: null, actividad_corregida: false })
      .executeTakeFirstOrThrow();

    const [result] = await c.results(gpx());

    expect(result).toMatchObject({ estado: "repetida", ruta: { id: Number(insertId) } });
  });
});

describe("Restaurar con un archivo", () => {
  it("Restaurar tal como estaba: mismo identificador, datos y cifras", async () => {
    const id = await imported(gpx());
    await c.edit(id, { nombre: "Senda", etiquetas: ["Monte"], actividad: "correr" }).expect(200);
    const row = await c.row(id);
    await c.trash([id]).expect(204);

    const results = await c.results(gpx(), { restore: id });

    expect(results).toMatchObject([{ estado: "restaurada", ruta: { id }, avisos: [] }]);
    expect(await c.row(id)).toEqual(row);
    expect((await c.files()).length).toBe(2);
  });

  it("Restaurar y actualizar con el JSON: puntos nuevos, mismos datos y aviso", async () => {
    const id = await imported(gpx());
    await c
      .edit(id, { notas: "Sombra", etiquetas: ["Monte"], actividad: "bicicleta" })
      .expect(200);
    await c.trash([id]).expect(204);
    const points = line().map((p) => ({ ...p, prec: 5 }));
    points.splice(30, 0, { at: 29.5, north: 59, alt: 500, prec: 90 });

    const results = await c.results(
      jsonFile(points, { notas: "Otras", etiquetas: ["Otra"], actividad: "caminar" }),
      { restore: id },
    );

    expect(results).toMatchObject([
      { estado: "restaurada", ruta: { id }, avisos: [{ codigo: "REPLACED_GPX" }] },
    ]);
    expect(await c.row(id)).toMatchObject({
      eliminada_en: null,
      origen: "json",
      puntos: 62,
      notas: "Sombra",
      actividad: "bicicleta",
    });
    expect(await c.tagsOf(id)).toEqual(["Monte"]);
  });

  it("GPX de una ruta importada desde JSON: vuelve tal como estaba", async () => {
    const id = await imported(json({ nombre: "Del JSON" }));
    const row = await c.row(id);
    await c.trash([id]).expect(204);

    const results = await c.results(gpx(), { restore: id });

    expect(results).toMatchObject([{ estado: "restaurada", avisos: [] }]);
    expect(await c.row(id)).toEqual(row);
  });

  it("Restaurar solo la indicada: las demás no se importan ni se modifican", async () => {
    const tracks = [{ segments: [line()] }, { segments: [line(61, 2, 1, 3600)] }];
    const [first, second] = (await c.results(gpxFile(tracks))).map((r) => r.ruta!.id);
    await c.trash([first!, second!]).expect(204);
    const file = gpxFile([...tracks, { segments: [line(61, 2, 1, 7200)] }]);

    const results = await c.results(file, { restore: second! });

    expect(results).toMatchObject([{ indice: 1, estado: "restaurada" }]);
    expect(await c.routes()).toHaveLength(2);
    expect((await c.row(first!))!.eliminada_en).not.toBeNull();
  });

  it("Ya no está en la papelera: 404 sin cambios, también si caducó o es ajena", async () => {
    const id = await deleted(gpx());
    const expectMissing = async (restore: number, cookie?: string) => {
      const before = await c.routes();
      const res = await c
        .upload(gpx(), { restore, ...(cookie ? { cookie } : {}) })
        .expect(404);
      expect(res.body.error.code).toBe("NOT_FOUND");
      expect(await c.routes()).toEqual(before);
    };

    await expectMissing(999_999);
    await expectMissing(id, c.cookies.berta);
    await c.restore([id]).expect(204);
    await expectMissing(id);
    await c.trash([id]).expect(204);
    await c.advance(TRASH_MS);
    await expectMissing(id);
  });

  it("El archivo no es el de la ruta: 409 ROUTE_MISMATCH sin cambios", async () => {
    const fromJson = await deleted(json());
    const before = await everything();

    for (const file of [
      json({ id: "otra" }),
      gpxFile([{ segments: [line(61, 2, 1, 3600)] }]),
    ]) {
      const res = await c.upload(file, { restore: fromJson }).expect(409);
      expect(res.body.error.code).toBe("ROUTE_MISMATCH");
    }
    expect(await everything()).toEqual(before);
  });

  it("Reemplazar y restaurar a la vez: 400 sin cambios", async () => {
    const id = await deleted(gpx());
    const before = await everything();

    const res = await c.upload(gpx(), { restore: id, replace: id }).expect(400);

    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(await everything()).toEqual(before);
  });
});

describe("Caducidad al importar", () => {
  it.each([
    ["JSON", json()],
    ["GPX", gpx()],
  ])("Importar una caducada sin purgar (%s): se importa como nueva", async (_, file) => {
    const old = await deleted(file);
    await c.advance(TRASH_MS);

    const [result] = await c.results(file);

    expect(result!.estado).toBe("importada");
    expect(result!.ruta!.id).not.toBe(old);
    expect(await c.routes()).toHaveLength(1);
    expect(await c.files()).toHaveLength(2);
  });
});

describe("Datos personales del JSON", () => {
  const personal = { nombre: "Senda", notas: "Con\nsombra", etiquetas: ["Monte", "Verano"] };

  it("JSON con datos personales: la ruta los tiene y se crean las etiquetas", async () => {
    const id = await imported(json(personal), c.cookies.berta);

    expect(await c.row(id)).toMatchObject({ nombre: "Senda", notas: "Con\nsombra" });
    expect(await c.tagsOf(id, c.cookies.berta)).toEqual(["Monte", "Verano"]);
    expect(await c.tags()).toEqual([]);
  });

  it("Datos fuera de los límites: se recortan u omiten sin rechazar la ruta", async () => {
    const valid = Array.from({ length: 25 }, (_, i) => `e${String(i).padStart(2, "0")}`);

    const id = await imported(
      json({
        nombre: 123,
        notas: "n".repeat(6000),
        // La repetida en mayúsculas no cuenta entre las 20.
        etiquetas: ["con, coma", "x".repeat(41), 7, "e00", "E00", ...valid],
      }),
    );

    const row = (await c.row(id))!;
    expect(row.nombre).toBeNull();
    expect(row.notas).toBe("n".repeat(5000));
    expect(await c.tagsOf(id)).toEqual(valid.slice(0, 20));
    expect(await c.tags()).toHaveLength(20);
  });

  it("JSON de la app sin datos personales: sin nombre, notas ni etiquetas", async () => {
    const id = await imported(json());

    expect(await c.row(id)).toMatchObject({ nombre: null, notas: null });
    expect(await c.tagsOf(id)).toEqual([]);
  });

  it("Repetida con otros datos: la ruta guardada no cambia", async () => {
    await imported(json(personal));
    const before = await everything();

    const [result] = await c.results(
      json({ nombre: "Otro", notas: "Otras", etiquetas: ["Nueva"] }),
    );

    expect(result!.estado).toBe("repetida");
    expect(await everything()).toEqual(before);
  });
});

describe("Reemplazar una ruta", () => {
  /** El mismo recorrido con un rodeo en medio: mismos extremos y otras cifras. */
  const detour = () => line().map((p, i) => (i === 30 ? { ...p, north: p.north + 3 } : p));
  const walk = (type: string) => gpxFile([{ type, segments: [detour()] }]);

  it.each([
    [
      "a petición",
      walk("walking"),
      walk("hiking"),
      true,
    ],
    [
      "por la prioridad del JSON",
      jsonFile(detour(), { actividad: "caminar" }),
      jsonFile(detour(), { actividad: "senderismo" }),
      false,
    ],
  ])(
    "Actividad corregida (%s): se conserva y las cifras son las de los puntos nuevos",
    async (_, newer, expected, asked) => {
      const id = await imported(gpx());
      await c.edit(id, { actividad: "senderismo" }).expect(200);
      const reference = await imported(expected, c.cookies.berta);

      const [result] = await c.results(newer, asked ? { replace: id } : {});

      expect(result).toMatchObject({ estado: "reemplazada", ruta: { id } });
      const row = (await c.row(id))!;
      const other = (await c.row(reference))!;
      expect(row).toMatchObject({ actividad: "senderismo", distancia: other.distancia });
      expect(row.miniatura).toBe(other.miniatura);
      expect(row.velocidad_maxima).toBe(other.velocidad_maxima);
      expect(row.actividad_corregida).toBeTruthy();
    },
  );

  it("Actividad sin corregir: toma la del archivo nuevo", async () => {
    const id = await imported(gpx());

    await c.results(json({ actividad: "bicicleta" }));

    expect(await c.row(id)).toMatchObject({ actividad: "bicicleta", origen: "json" });
  });

  it("Datos personales al reemplazar: solo los que la ruta no tiene", async () => {
    const id = await imported(gpx());
    await c.edit(id, { notas: "Mías" }).expect(200);

    await c.results(json({ nombre: "Del JSON", notas: "Otras", etiquetas: ["Uno", "Dos"] }));

    expect(await c.row(id)).toMatchObject({ notas: "Mías", nombre: "Del JSON" });
    expect(await c.tagsOf(id)).toEqual(["Dos", "Uno"]);
  });
});
