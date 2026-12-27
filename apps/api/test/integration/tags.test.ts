import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { type OrganizeContext, organizeContext } from "./organize.helpers.ts";

let c: OrganizeContext;

beforeAll(async () => {
  c = await organizeContext();
});
afterAll(() => c.t.close());
beforeEach(() => c.reset());

const names = async (cookie?: string) => (await c.tags(cookie)).map((tag) => tag.nombre);
const tagged = async (etiquetas: string[], cookie?: string) => {
  const id = await c.route({}, cookie ? { cookie } : {});
  await c.edit(id, { etiquetas }, cookie).expect(200);
  return id;
};
const many = (count: number, prefix = "e") =>
  Array.from({ length: count }, (_, i) => `${prefix}${String(i).padStart(2, "0")}`);
const rename = (id: number, body: object, cookie?: string) =>
  c.call("patch", `/etiquetas/${id}`, cookie).send(body);
const remove = (id: number, cookie?: string) => c.call("delete", `/etiquetas/${id}`, cookie);

describe("Etiquetas de la cuenta", () => {
  it("Etiqueta nueva: se crea y aparece entre las de la cuenta", async () => {
    await tagged(["Pirineos"]);

    expect(await c.tags()).toEqual([{ id: expect.any(Number), nombre: "Pirineos", rutas: 1 }]);
  });

  it("Mayúsculas y espacios: « monte » es «Monte» y no se crea otra", async () => {
    await tagged(["Monte"]);

    const id = await tagged([" monte ", "MONTE", "Con   nieve"]);

    expect(await c.tagsOf(id)).toEqual(["Con nieve", "Monte"]);
    expect(await names()).toEqual(["Con nieve", "Monte"]);
  });

  it("Acentos: «Aragon» y «Aragón» son dos etiquetas distintas", async () => {
    await tagged(["Aragon"]);
    const id = await tagged(["Aragón"]);

    expect(await c.tagsOf(id)).toEqual(["Aragón"]);
    expect(await names()).toHaveLength(2);
  });

  it("Misma etiqueta en otra cuenta: al renombrarla, la otra no cambia", async () => {
    await tagged(["Monte"]);
    await tagged(["Monte"], c.cookies.berta);

    await rename(await c.tagId("Monte"), { nombre: "Sierra" }).expect(200);

    expect(await names()).toEqual(["Sierra"]);
    expect(await names(c.cookies.berta)).toEqual(["Monte"]);
  });
});

describe("Límites de las etiquetas", () => {
  it.each(["", "   ", "a".repeat(41), "uno, dos"])(
    "Etiqueta no válida: «%s» responde 400 sin cambios",
    async (tag) => {
      const id = await tagged(["Monte"]);

      for (const res of [
        await c.edit(id, { etiquetas: [tag] }),
        await c.batch({ rutas: [id], anadir: [tag] }),
        await rename(await c.tagId("Monte"), { nombre: tag }),
      ]) {
        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe("VALIDATION_ERROR");
      }
      expect(await c.tagsOf(id)).toEqual(["Monte"]);
      expect(await names()).toEqual(["Monte"]);
    },
  );

  it("Demasiadas etiquetas en una ruta: 21 distintas responden 400", async () => {
    const id = await tagged(["Monte"]);
    await c.edit(id, { etiquetas: ["🌲".repeat(40), ...many(19)] }).expect(200);

    const res = await c.edit(id, { etiquetas: many(21) }).expect(400);

    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(await c.tagsOf(id)).toHaveLength(20);
  });
});

describe("Etiquetar varias rutas", () => {
  it("Añadir y quitar: las demás etiquetas de cada ruta se conservan", async () => {
    const ids = [
      await tagged(["Pendiente", "Verano"]),
      await tagged(["Pendiente"]),
      await tagged(["Invierno"]),
    ];

    await c
      .batch({
        rutas: [...ids, ids[0]],
        anadir: ["Pirineos"],
        quitar: [await c.tagId("Pendiente")],
      })
      .expect(204);

    expect(await Promise.all(ids.map((id) => c.tagsOf(id)))).toEqual([
      ["Pirineos", "Verano"],
      ["Pirineos"],
      ["Invierno", "Pirineos"],
    ]);
  });

  it("Ruta no disponible en el lote: 409 sin indicar cuál y sin cambios", async () => {
    const own = await tagged(["Monte"]);
    const foreign = await c.route({}, { cookie: c.cookies.berta });
    const deleted = await c.route();
    await c.trash([deleted]).expect(204);
    const bodies = [];

    for (const other of [999_999, foreign, deleted]) {
      const res = await c.batch({ rutas: [own, other], anadir: ["Nueva"] }).expect(409);
      expect(res.body.error.code).toBe("ROUTES_UNAVAILABLE");
      bodies.push(res.body);
    }
    expect(new Set(bodies.map((body) => JSON.stringify(body))).size).toBe(1);
    expect(await c.tagsOf(own)).toEqual(["Monte"]);
    expect(await names()).toEqual(["Monte"]);
  });

  it("Límite superado en el lote: 409, sin cambios ni etiquetas creadas", async () => {
    const full = await tagged(many(20));
    const free = await c.route();

    const res = await c.batch({ rutas: [free, full], anadir: ["Nueva"] }).expect(409);

    expect(res.body.error.code).toBe("TOO_MANY_TAGS");
    expect(await c.tagsOf(free)).toEqual([]);
    expect(await names()).toEqual(many(20));
    // Quitando una a la vez sí cabe.
    await c
      .batch({ rutas: [full], anadir: ["Nueva"], quitar: [await c.tagId("e00")] })
      .expect(204);
  });

  it("Lote demasiado grande: 101 rutas responden 400", async () => {
    const res = await c
      .batch({ rutas: Array.from({ length: 101 }, (_, i) => i + 1), anadir: ["Monte"] })
      .expect(400);

    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    await c.batch({ rutas: [], anadir: ["Monte"] }).expect(400);
    await c.batch({ rutas: [1], anadir: [], quitar: [] }).expect(400);
  });
});

describe("Consultar las etiquetas", () => {
  it("Número de rutas: sin contar las de la papelera, por orden alfabético", async () => {
    await tagged(["Monte"]);
    await tagged(["Monte", "árbol"]);
    await c.trash([await tagged(["Monte", "Zarza"])]).expect(204);

    expect((await c.tags()).map(({ nombre, rutas }) => [nombre, rutas])).toEqual([
      ["árbol", 1],
      ["Monte", 2],
      ["Zarza", 0],
    ]);
  });

  it("Etiqueta sin rutas: sigue en la consulta, con 0 rutas", async () => {
    const id = await tagged(["Monte"]);

    await c.edit(id, { etiquetas: [] }).expect(200);

    expect(await c.tags()).toMatchObject([{ nombre: "Monte", rutas: 0 }]);
  });
});

describe("Renombrar y unir etiquetas", () => {
  it("Renombrar: en todas sus rutas, también las de la papelera", async () => {
    const kept = await tagged(["Pirineo"]);
    const deleted = await tagged(["Pirineo"]);
    await c.trash([deleted]).expect(204);

    await rename(await c.tagId("Pirineo"), { nombre: "Pirineos" }).expect(200);

    await c.restore([deleted]).expect(204);
    expect(await c.tagsOf(kept)).toEqual(["Pirineos"]);
    expect(await c.tagsOf(deleted)).toEqual(["Pirineos"]);
  });

  it("Cambiar solo las mayúsculas: la misma etiqueta pasa a mostrarse así", async () => {
    await tagged(["monte"]);
    const id = await c.tagId("monte");

    const res = await rename(id, { nombre: "Monte" }).expect(200);

    expect(res.body).toEqual({ id, nombre: "Monte" });
    expect(await names()).toEqual(["Monte"]);
  });

  it("Nombre ocupado: 409 TAG_EXISTS sin confirmar la unión", async () => {
    await tagged(["Pirineo"]);
    await tagged(["Pirineos"]);
    const before = await c.tags();

    const res = await rename(await c.tagId("Pirineo"), { nombre: "pirineos" }).expect(409);

    expect(res.body.error.code).toBe("TAG_EXISTS");
    expect(await c.tags()).toEqual(before);
  });

  it("Unir: queda la que tenía el nombre, una sola vez en cada ruta", async () => {
    const ids = [
      await tagged(["Pirineo"]),
      await tagged(["Pirineos"]),
      await tagged(["Pirineo", "Pirineos"]),
    ];
    const target = await c.tagId("Pirineos");

    const res = await rename(await c.tagId("Pirineo"), { nombre: "PIRINEOS", unir: true });

    expect(res.body).toEqual({ id: target, nombre: "Pirineos" });
    expect(await c.tags()).toEqual([{ id: target, nombre: "Pirineos", rutas: 3 }]);
    for (const id of ids) expect(await c.tagsOf(id)).toEqual(["Pirineos"]);
  });
});

describe("Eliminar una etiqueta", () => {
  it("Eliminar una etiqueta en uso: las rutas se conservan con las demás", async () => {
    const ids = [await tagged(["Monte", "Verano"]), await tagged(["Monte"])];

    await remove(await c.tagId("Monte")).expect(204);

    expect(await c.tagsOf(ids[0]!)).toEqual(["Verano"]);
    expect(await c.tagsOf(ids[1]!)).toEqual([]);
    expect((await c.get("/rutas")).body.totales.rutas).toBe(2);
  });
});

describe("Privacidad de las etiquetas", () => {
  it("Etiqueta ajena: 404 al renombrar, eliminar o quitar, también como administrador", async () => {
    await tagged(["Monte"]);
    const foreign = await c.tagId("Monte");
    const before = await c.tags();

    for (const cookie of [c.cookies.berta, c.cookies.admin]) {
      const own = await tagged(["Propia"], cookie);
      for (const res of [
        await rename(foreign, { nombre: "Otra" }, cookie),
        await rename(foreign, { nombre: "Propia", unir: true }, cookie),
        await remove(foreign, cookie),
        await c.batch({ rutas: [own], anadir: ["Nueva"], quitar: [foreign] }, cookie),
      ]) {
        expect(res.status).toBe(404);
        expect(res.body.error.code).toBe("NOT_FOUND");
        expect(res.body).toEqual((await remove(999_999, cookie)).body);
      }
      expect(await c.tagsOf(own, cookie)).toEqual(["Propia"]);
    }
    expect(await c.tags()).toEqual(before);
  });

  it("Eliminar la cuenta con etiquetas: se borran sus etiquetas, rutas y archivos", async () => {
    const id = await c.t.seed({ email: "carla@example.org" });
    const cookie = await c.t.signIn("carla@example.org");
    await tagged(["Monte"], cookie);
    await c.trash([await tagged(["Monte"], cookie)], cookie).expect(204);

    await c
      .call("post", `/cuentas/${id}/eliminar`, c.cookies.admin)
      .send({ correo: "carla@example.org" })
      .expect(204);

    for (const table of ["rutas", "etiquetas", "archivos"] as const) {
      const rows = await c.t.db.selectFrom(table).select("id").where("cuenta_id", "=", id).execute();
      expect(rows).toEqual([]);
    }
    expect(await c.t.db.selectFrom("rutas_etiquetas").selectAll().execute()).toEqual([]);
  });
});
