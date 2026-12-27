import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { line } from "../fixtures/tracks.ts";
import { type OrganizeContext, organizeContext } from "./organize.helpers.ts";

let c: OrganizeContext;

beforeAll(async () => {
  c = await organizeContext();
});
afterAll(() => c.t.close());
beforeEach(() => c.reset());

async function named(data: object, overrides: Record<string, unknown> = {}) {
  const id = await c.route(overrides);
  await c.edit(id, data).expect(200);
  return id;
}

type Query = Record<string, string | number | (string | number)[]>;
const list = (query: Query, cookie?: string) => c.get("/rutas", cookie).query(query);
const ids = async (query: Query) =>
  ((await list(query).expect(200)).body.rutas as { id: number }[]).map((r) => r.id).sort();

describe("Búsqueda por texto", () => {
  it("Sin mayúsculas ni acentos: cada palabra en un campo", async () => {
    const id = await named({ nombre: "Subida a Peñarroya", notas: "Bajo Aragón" });

    expect(await ids({ texto: "penarroya aragon" })).toEqual([id]);
    expect(await ids({ texto: "  ARAGÓN   PEÑARROYA " })).toEqual([id]);
  });

  it("Falta una palabra: no se recibe", async () => {
    await named({ nombre: "Subida a Peñarroya" });

    expect(await ids({ texto: "peñarroya aragón" })).toEqual([]);
  });

  it("Caracteres especiales: «100%», «_» y «\\» se buscan tal cual", async () => {
    await named({ nombre: "100 km" });
    const percent = await named({ notas: "al 100%" });
    const under = await named({ nombre: "a_b \\ c" });
    await named({ nombre: "axb" });

    expect(await ids({ texto: "100%" })).toEqual([percent]);
    expect(await ids({ texto: "a_b" })).toEqual([under]);
    expect(await ids({ texto: "\\" })).toEqual([under]);
  });

  it("Texto vacío o demasiado largo: sin filtro o 400", async () => {
    await c.route();
    await named({ nombre: "Senda" });

    expect(await ids({ texto: "   " })).toHaveLength(2);
    for (const path of ["/rutas", "/rutas/calendario"]) {
      const res = await c.get(path).query({ texto: "a".repeat(201) }).expect(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    }
    await list({ texto: "🌲".repeat(200) }).expect(200);
  });
});

describe("Filtro por etiquetas", () => {
  it("Varias etiquetas: solo las rutas que tienen todas", async () => {
    const both = await named({ etiquetas: ["Pirineos", "Con nieve"] });
    await named({ etiquetas: ["Pirineos"] });
    await named({ etiquetas: ["Con nieve"] });
    const etiqueta = [await c.tagId("Pirineos"), await c.tagId("Con nieve")];

    expect(await ids({ etiqueta })).toEqual([both]);
    expect(await ids({ etiqueta: etiqueta[0]! })).toHaveLength(2);
  });

  it("Todos los filtros a la vez: en todas las páginas y en los totales", async () => {
    const wanted: number[] = [];
    for (let i = 0; i < 30; i++) {
      wanted.push(await named({ nombre: "Senda", etiquetas: ["Monte"] }));
    }
    await named({ nombre: "Senda" });
    await named({ etiquetas: ["Monte"] });
    await named({ nombre: "Senda", etiquetas: ["Monte"] }, { actividad: "bicicleta" });
    const july = await c.route({}, { points: line(61, 2, 1, 70 * 86_400) });
    await c.edit(july, { nombre: "Senda", etiquetas: ["Monte"] }).expect(200);
    const query = {
      actividad: "correr",
      desde: "2026-05-01",
      hasta: "2026-05-31",
      texto: "senda",
      etiqueta: await c.tagId("Monte"),
    };

    const first = (await list(query).expect(200)).body;
    const second = (await list({ ...query, cursor: first.siguiente }).expect(200)).body;

    const all = [...first.rutas, ...second.rutas];
    expect(all.map((r) => r.id).sort((a, b) => a - b)).toEqual(wanted);
    expect(second.siguiente).toBeNull();
    for (const page of [first, second]) {
      expect(page.totales.rutas).toBe(30);
      expect(page.totales.distanciaMetros).toBeCloseTo(
        all.reduce((sum, r) => sum + r.distanciaMetros, 0),
      );
    }
  });

  it("Etiqueta inexistente o ajena: lista vacía en ambos casos", async () => {
    await c.route();
    const foreign = await c.route({}, { cookie: c.cookies.berta });
    await c.edit(foreign, { etiquetas: ["Monte"] }, c.cookies.berta).expect(200);

    for (const etiqueta of [999_999, await c.tagId("Monte", c.cookies.berta)]) {
      const res = await list({ etiqueta }).expect(200);
      expect(res.body.rutas).toEqual([]);
      expect(res.body.totales.rutas).toBe(0);
    }
    await list({ etiqueta: "monte" }).expect(400);
    await list({ etiqueta: Array.from({ length: 21 }, (_, i) => i + 1) }).expect(400);
  });
});

describe("Listado de rutas", () => {
  it("Etiquetas en el listado: por orden alfabético, o una lista vacía", async () => {
    const bare = await c.route();
    const tagged = await named({ etiquetas: ["Zarza", "árbol"] });

    const { rutas } = (await list({})).body as {
      rutas: { id: number; etiquetas: { nombre: string }[] }[];
    };

    const of = (id: number) => rutas.find((r) => r.id === id)!.etiquetas.map((t) => t.nombre);
    expect(of(tagged)).toEqual(["árbol", "Zarza"]);
    expect(of(bare)).toEqual([]);
  });
});

describe("Consulta del calendario", () => {
  it("Calendario con texto y etiquetas: días y totales de las que cumplen ambos", async () => {
    await named({ nombre: "Senda", etiquetas: ["Monte"] });
    await named({ nombre: "Senda" });
    await named({ etiquetas: ["Monte"] });
    const etiqueta = await c.tagId("Monte");

    for (const mes of ["2026-05", undefined]) {
      const res = await c
        .get("/rutas/calendario")
        .query({ texto: "senda", etiqueta, ...(mes ? { mes } : {}) })
        .expect(200);
      expect(res.body.mes).toBe("2026-05");
      expect(res.body.totales.rutas).toBe(1);
      expect(res.body.dias).toMatchObject([{ rutas: 1 }]);
    }
  });
});
