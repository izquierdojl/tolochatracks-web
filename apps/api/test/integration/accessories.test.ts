import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { MAX_PHOTO_BYTES } from "../../src/accessories/names.ts";
import { app0, dht, dqt, jpeg, segment, sof } from "../fixtures/jpeg.ts";
import { type AccessoriesContext, accessoriesContext } from "./accessories.helpers.ts";

let c: AccessoriesContext;

beforeAll(async () => {
  c = await accessoriesContext();
});
afterAll(() => c.t.close());
beforeEach(() => c.reset());

const photo = (scan: string) => jpeg({ frame: [sof({ width: 800, height: 600 }), dht()], scan: Buffer.from(scan) });
const smallPhoto = (scan: string) => jpeg({ scan: Buffer.from(scan) });

describe("Fichas de accesorios", () => {
  it("Crear un accesorio: aparece con sus datos, sin tipo, foto, uso por defecto ni uso", async () => {
    const res = await c.create();
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      id: expect.any(Number),
      modelo: "Zapatillas ficticias",
      descripcion: null,
      precioCentimos: 12000,
      adquirido: "2026-01-01",
      retirado: null,
      tipo: null,
      actividades: [],
      fotoEn: null,
      uso: {
        salidas: 0,
        distanciaMetros: 0,
        tiempoActivoSegundos: 0,
        costePorSalidaCentimos: null,
        costePorKmCentimos: null,
      },
    });
    expect(await c.list()).toEqual([res.body]);
  });

  it("Falta un dato obligatorio: 400 VALIDATION_ERROR con el campo y sin cambios", async () => {
    const required = {
      modelo: "Zapatillas ficticias",
      precioCentimos: 12000,
      adquirido: "2026-01-01",
    };
    for (const field of ["modelo", "precioCentimos", "adquirido"] as const) {
      const body: Record<string, unknown> = { ...required };
      delete body[field];
      const res = await c.accessory("post", "").send(body);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
      expect(res.body.error.details[0].field).toBe(field);
    }
    expect(await c.list()).toEqual([]);

    const { id } = await c.createOk();
    for (const [field, value] of [
      ["modelo", ""],
      ["precioCentimos", null],
      ["adquirido", ""],
    ] as const) {
      const res = await c.edit(id, { [field]: value });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
      expect(res.body.error.details[0].field).toBe(field);
    }
    expect((await c.get(id)).body).toMatchObject(required);
  });

  it("Editar un solo campo del accesorio: cambia el precio y los costes, y lo demás se conserva", async () => {
    const created = await c.createOk({
      descripcion: "Para salidas largas",
      tipo: "Zapatillas",
    });
    const route = await c.route();
    await c.link(route, [created.id]);
    expect((await c.get(created.id)).body.uso.costePorSalidaCentimos).toBe(12000);

    const res = await c.edit(created.id, { precioCentimos: 24000 }).expect(200);

    expect(res.body.precioCentimos).toBe(24000);
    expect(res.body.modelo).toBe(created.modelo);
    expect(res.body.descripcion).toBe("Para salidas largas");
    expect(res.body.tipo).toEqual(created.tipo);
    expect(res.body.uso).toMatchObject({
      salidas: 1,
      costePorSalidaCentimos: 24000,
    });
  });

  it("Mismo modelo dos veces: son dos fichas distintas, cada una con su uso", async () => {
    const first = await c.createOk();
    const second = await c.createOk({ precioCentimos: 6000 });
    expect(first.id).not.toBe(second.id);

    const route = await c.route();
    await c.link(route, [first.id]);

    expect((await c.get(first.id)).body.uso.salidas).toBe(1);
    expect((await c.get(second.id)).body.uso.salidas).toBe(0);
  });
});

describe("Límites de los accesorios", () => {
  it("Datos del accesorio fuera de los límites: 400 con el campo afectado", async () => {
    for (const [field, body] of [
      ["modelo", { modelo: "a".repeat(101) }],
      ["descripcion", { descripcion: "a".repeat(1001) }],
      ["precioCentimos", { precioCentimos: -1 }],
      ["precioCentimos", { precioCentimos: 10_000_001 }],
      ["adquirido", { adquirido: "2026-05-02" }],
      ["adquirido", { adquirido: "2026-02-30" }],
    ] as const) {
      const res = await c.create(body);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
      expect(res.body.error.details[0].field).toBe(field);
    }
    expect(await c.list()).toEqual([]);
  });

  it("Accesorio gratuito: se acepta y sus costes son 0 en cuanto tiene uso", async () => {
    const free = await c.createOk({ precioCentimos: 0 });
    expect(free.uso.costePorSalidaCentimos).toBeNull();
    const route = await c.route();
    await c.link(route, [free.id]);

    const used = (await c.get(free.id)).body;
    expect(used.uso.salidas).toBe(1);
    expect(used.uso.costePorSalidaCentimos).toBe(0);
    expect(used.uso.costePorKmCentimos).toBe(0);
  });

  it("Demasiados accesorios: con 200, algunos retirados, el siguiente responde 409 TOO_MANY_ACCESSORIES", async () => {
    await c.t.db
      .insertInto("accesorios")
      .values(
        Array.from({ length: 200 }, (_, i) => ({
          cuenta_id: c.ids.ana,
          modelo: `Ficticio ${String(i).padStart(3, "0")}`,
          precio_centimos: 1000,
          adquirido: "2026-01-01",
          retirado: i < 5 ? "2026-04-01" : null,
          creado_en: c.t.now(),
        })),
      )
      .execute();

    const res = await c.create({ modelo: "Uno más" }).expect(409);

    expect(res.body.error.code).toBe("TOO_MANY_ACCESSORIES");
    expect((await c.list()).length).toBe(200);
  });
});

describe("Tipos de accesorio", () => {
  it("Tipo nuevo: se crea y aparece con 1 accesorio", async () => {
    const created = await c.createOk({ tipo: "Zapatillas" });

    expect(created.tipo).toEqual({ id: expect.any(Number), nombre: "Zapatillas" });
    expect(await c.types()).toEqual([
      { id: created.tipo!.id, nombre: "Zapatillas", accesorios: 1 },
    ]);
  });

  it("Tipo existente con otras mayúsculas: « zapatillas » queda con «Zapatillas»", async () => {
    const first = await c.createOk({ tipo: "Zapatillas" });
    const second = await c.createOk({ tipo: " zapatillas " });

    expect(second.tipo).toEqual(first.tipo);
    expect(await c.types()).toEqual([
      { id: first.tipo!.id, nombre: "Zapatillas", accesorios: 2 },
    ]);
  });

  it("Quitar el tipo: el accesorio queda sin tipo y el tipo sigue disponible", async () => {
    const created = await c.createOk({ tipo: "Zapatillas" });

    const res = await c.edit(created.id, { tipo: "" }).expect(200);

    expect(res.body.tipo).toBeNull();
    expect(await c.types()).toEqual([
      { id: created.tipo!.id, nombre: "Zapatillas", accesorios: 0 },
    ]);
  });
});

describe("Gestionar los tipos", () => {
  it("Renombrar un tipo: todos sus accesorios, también los retirados, muestran el nuevo nombre", async () => {
    const active = await c.createOk({ tipo: "Zapas" });
    const retired = await c.createOk({ modelo: "Otras", tipo: "Zapas" });
    await c.retire(retired.id, "2026-05-01").expect(200);

    const res = await c.renameType(active.tipo!.id, { nombre: "Zapatillas" }).expect(200);

    expect(res.body).toMatchObject({ id: active.tipo!.id, nombre: "Zapatillas", accesorios: 2 });
    expect((await c.get(active.id)).body.tipo?.nombre).toBe("Zapatillas");
    expect((await c.get(retired.id)).body.tipo?.nombre).toBe("Zapatillas");
  });

  it("Nombre de tipo ocupado: 409 TYPE_EXISTS sin unir y sin cambios", async () => {
    const zapas = await c.createOk({ tipo: "Zapas" });
    await c.createOk({ tipo: "Zapatillas" });
    const before = await c.types();

    const res = await c.renameType(zapas.tipo!.id, { nombre: "zapatillas" }).expect(409);

    expect(res.body.error.code).toBe("TYPE_EXISTS");
    expect(await c.types()).toEqual(before);
  });

  it("Unir tipos con el mismo uso por defecto: queda el tipo existente y su accesorio conserva el uso", async () => {
    const disappearing = await c.createOk({
      modelo: "Zapas viejas",
      tipo: "Zapas",
      actividades: ["correr", "caminar"],
    });
    const remaining = await c.createOk({
      modelo: "Zapatillas nuevas",
      tipo: "Zapatillas",
      actividades: ["correr"],
    });

    const res = await c
      .renameType(disappearing.tipo!.id, { nombre: "Zapatillas", unir: true })
      .expect(200);

    expect(res.body).toMatchObject({
      id: remaining.tipo!.id,
      nombre: "Zapatillas",
      accesorios: 2,
    });
    expect(await c.types()).toEqual([
      { id: remaining.tipo!.id, nombre: "Zapatillas", accesorios: 2 },
    ]);
    expect((await c.get(disappearing.id)).body).toMatchObject({
      tipo: { id: remaining.tipo!.id, nombre: "Zapatillas" },
      actividades: ["caminar"],
    });
    expect((await c.get(remaining.id)).body.actividades).toEqual(["correr"]);
  });

  it("Eliminar un tipo: sus accesorios quedan sin tipo y conservan actividades y uso", async () => {
    const type1 = await c.createOk({ tipo: "Bastones", actividades: ["senderismo"] });
    const type2 = await c.createOk({
      modelo: "Bastones dos",
      tipo: "Bastones",
      actividades: ["caminar"],
    });
    const route = await c.route();
    await c.link(route, [type1.id]);

    await c.removeType(type1.tipo!.id).expect(204);

    expect(await c.types()).toEqual([]);
    expect((await c.get(type1.id)).body).toMatchObject({
      tipo: null,
      actividades: ["senderismo"],
      uso: { salidas: 1 },
    });
    expect((await c.get(type2.id)).body).toMatchObject({
      tipo: null,
      actividades: ["caminar"],
    });
  });
});

describe("Uso por defecto", () => {
  it("Marcar para dos actividades: la ficha lo indica y las rutas que ya existían no cambian", async () => {
    const existing = await c.route();

    const created = await c.createOk({ actividades: ["caminar", "senderismo"] });

    expect(created.actividades).toEqual(["caminar", "senderismo"]);
    expect((await c.get(created.id)).body.actividades).toEqual(["caminar", "senderismo"]);
    expect(await c.routeAccessories(existing)).toEqual([]);
  });

  it("Conflicto sin confirmar: 409 DEFAULT_IN_USE que nombra el accesorio y la actividad", async () => {
    await c.createOk({ modelo: "Zapatillas alba", tipo: "Zapas", actividades: ["correr"] });

    const res = await c
      .create({ modelo: "Zapatillas cumbre", tipo: "Zapas", actividades: ["correr"] })
      .expect(409);

    expect(res.body.error.code).toBe("DEFAULT_IN_USE");
    expect(JSON.stringify(res.body.error.details)).toContain("Zapatillas alba");
    expect(JSON.stringify(res.body.error.details)).toContain("correr");
    expect(await c.list()).toHaveLength(1);
  });

  it("Sustituir al anterior: quita solo las actividades en conflicto y no toca las rutas asociadas", async () => {
    const previous = await c.createOk({
      modelo: "Zapatillas alba",
      tipo: "Zapas",
      actividades: ["correr", "caminar"],
    });
    const route = await c.route({ actividad: "correr" });
    expect(await c.routeAccessories(route)).toEqual([
      { id: previous.id, modelo: "Zapatillas alba", automatico: true },
    ]);

    const next = await c
      .create({
        modelo: "Zapatillas cumbre",
        tipo: "Zapas",
        actividades: ["correr"],
        sustituir: true,
      })
      .expect(201);

    expect(next.body.actividades).toEqual(["correr"]);
    expect((await c.get(previous.id)).body.actividades).toEqual(["caminar"]);
    expect(await c.routeAccessories(route)).toEqual([
      { id: previous.id, modelo: "Zapatillas alba", automatico: true },
    ]);
  });

  it("Conflicto al cambiar el tipo: exige la misma confirmación", async () => {
    await c.createOk({ modelo: "Zapatillas alba", tipo: "Zapas", actividades: ["correr"] });
    const other = await c.createOk({
      modelo: "Zapatillas cumbre",
      tipo: "Bastones",
      actividades: ["correr"],
    });

    const res = await c.edit(other.id, { tipo: "Zapas" }).expect(409);

    expect(res.body.error.code).toBe("DEFAULT_IN_USE");
    expect((await c.get(other.id)).body.tipo?.nombre).toBe("Bastones");
  });

  it("Accesorios sin tipo por defecto: dos para senderismo sin pedir confirmación", async () => {
    const first = await c.create({
      modelo: "Sin tipo uno",
      actividades: ["senderismo"],
    });
    const second = await c.create({
      modelo: "Sin tipo dos",
      actividades: ["senderismo"],
    });

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect((await c.get(first.body.id)).body.actividades).toEqual(["senderismo"]);
    expect((await c.get(second.body.id)).body.actividades).toEqual(["senderismo"]);
  });

  it("Marcados a la vez: dos peticiones simultáneas sin confirmar dejan solo una", async () => {
    const first = await c.createOk({ modelo: "Alba", tipo: "Zapas" });
    const second = await c.createOk({ modelo: "Cumbre", tipo: "Zapas" });

    const results = await Promise.all([
      c.edit(first.id, { actividades: ["correr"] }),
      c.edit(second.id, { actividades: ["correr"] }),
    ]);

    expect(results.map((res) => res.status).sort()).toEqual([200, 409]);
    const failed = results.find((res) => res.status === 409)!;
    expect(failed.body.error.code).toBe("DEFAULT_IN_USE");
    expect((await c.list()).filter((item) => item.actividades.includes("correr"))).toHaveLength(1);
  });
});

describe("Retirar y reactivar", () => {
  it("Retirar un accesorio: conserva ficha, rutas y cifras, y deja de ser por defecto", async () => {
    const created = await c.createOk({ tipo: "Zapas", actividades: ["correr"] });
    const route = await c.route({ actividad: "correr" });
    const before = (await c.get(created.id)).body;
    expect(before.uso.salidas).toBe(1);

    const retired = await c.retire(created.id, "2026-05-01").expect(200);

    expect(retired.body).toMatchObject({ retirado: "2026-05-01", actividades: [] });
    expect(retired.body.uso).toEqual(before.uso);
    expect((await c.list()).map((item) => item.id)).toContain(created.id);
    expect(await c.routeAccessories(route)).toHaveLength(1);
    // Una ruta importada después ya no lo recibe.
    const later = await c.route({ actividad: "correr" });
    expect(await c.routeAccessories(later)).toEqual([]);
  });

  it("Reactivar un accesorio: vuelve a estar en uso con su historial y sin actividades por defecto", async () => {
    const created = await c.createOk({ tipo: "Zapas", actividades: ["correr"] });
    await c.route({ actividad: "correr" });
    await c.retire(created.id, "2026-05-01").expect(200);

    const res = await c.reactivate(created.id).expect(200);

    expect(res.body.retirado).toBeNull();
    expect(res.body.actividades).toEqual([]);
    expect(res.body.uso.salidas).toBe(1);
    const list = await c.list();
    expect(list[0]!.id).toBe(created.id);
  });

  it("Fecha de retirada no válida: anterior a la adquisición, posterior a hoy o adquisición posterior", async () => {
    const created = await c.createOk();
    for (const fecha of ["2025-12-31", "2026-05-02"]) {
      const res = await c.retire(created.id, fecha).expect(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
      expect(res.body.error.details[0].field).toBe("fecha");
    }
    expect((await c.get(created.id)).body.retirado).toBeNull();

    await c.retire(created.id, "2026-03-01").expect(200);
    const edit = await c.edit(created.id, { adquirido: "2026-04-01" }).expect(400);
    expect(edit.body.error.code).toBe("VALIDATION_ERROR");
    expect(edit.body.error.details[0].field).toBe("adquirido");
    expect((await c.get(created.id)).body.adquirido).toBe("2026-01-01");
  });

  it("Retirado por defecto: 409 ACCESSORY_RETIRED y no cambia nada", async () => {
    const created = await c.createOk({ tipo: "Zapas" });
    await c.retire(created.id, "2026-05-01").expect(200);
    const before = await c.get(created.id);

    const res = await c.edit(created.id, { actividades: ["correr"] }).expect(409);

    expect(res.body.error.code).toBe("ACCESSORY_RETIRED");
    expect((await c.get(created.id)).body).toEqual(before.body);
  });
});

describe("Eliminar un accesorio", () => {
  it("Eliminar un accesorio con rutas: desaparece de historial y papelera sin tocar las rutas", async () => {
    const keep = await c.createOk({ modelo: "Se queda" });
    const gone = await c.createOk({ modelo: "Se elimina" });
    const visibleRoute = await c.route();
    const trashedRoute = await c.route();
    await c.link(visibleRoute, [keep.id, gone.id]);
    await c.link(trashedRoute, [keep.id, gone.id]);
    await c.trash([trashedRoute]).expect(204);
    const beforeVisible = await c.row(visibleRoute);
    const beforeTrashed = await c.row(trashedRoute);

    await c.remove(gone.id).expect(204);

    expect((await c.get(gone.id)).status).toBe(404);
    expect(await c.routeAccessories(visibleRoute)).toEqual([
      { id: keep.id, modelo: "Se queda", automatico: false },
    ]);
    expect(await c.row(visibleRoute)).toEqual(beforeVisible);
    expect(await c.row(trashedRoute)).toEqual(beforeTrashed);
    await c.restore([trashedRoute]).expect(204);
    expect(await c.routeAccessories(trashedRoute)).toEqual([
      { id: keep.id, modelo: "Se queda", automatico: false },
    ]);
  });
});

describe("Rutas asociadas", () => {
  it("Rutas asociadas: cuenta las del historial y la papelera, y uso solo las del historial", async () => {
    const accessory = await c.createOk({ modelo: "Zapatillas" });
    const visibleRoute = await c.route();
    const trashedRoute = await c.route();
    await c.link(visibleRoute, [accessory.id]);
    await c.link(trashedRoute, [accessory.id]);
    await c.trash([trashedRoute]).expect(204);

    const detail = (await c.get(accessory.id)).body;
    expect(detail.rutas).toBe(2);
    expect(detail.uso.salidas).toBe(1);
    expect((await c.list()).find((item) => item.id === accessory.id)?.rutas).toBe(2);
  });
});

describe("Foto del accesorio", () => {
  it("Guardar y sustituir la foto: solo se conserva la segunda", async () => {
    const created = await c.createOk();
    const first = photo("foto-ficticia-primera");
    const second = photo("foto-ficticia-segunda");

    const put1 = await c.photoPut(created.id, first).expect(200);
    expect(put1.body.fotoEn).toBe(c.t.now().toISOString());
    const got1 = await c.photoGet(created.id);
    expect(got1.status).toBe(200);
    expect(got1.headers["content-type"]).toBe("image/jpeg");
    expect(got1.headers["x-content-type-options"]).toBe("nosniff");
    expect(got1.body).toEqual(first);

    await c.photoPut(created.id, second).expect(200);

    expect((await c.photoGet(created.id)).body).toEqual(second);
    const rows = await c.t.db.selectFrom("accesorios_fotos").selectAll().execute();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.datos).toEqual(second);
  });

  it("Foto no admitida: PNG, 1.025 píxeles de ancho o EXIF responden 400 INVALID_PHOTO y conservan la anterior", async () => {
    const created = await c.createOk();
    const valid = smallPhoto("foto-ficticia-válida");
    await c.photoPut(created.id, valid).expect(200);
    const invalid = [
      Buffer.from("89504e470d0a1a0a0000000d49484452", "hex"),
      jpeg({ frame: [sof({ width: 1025, height: 100 }), dht()] }),
      jpeg({ head: [app0(), segment(0xe1, Buffer.from("Exif")), dqt()] }),
    ];
    for (const data of invalid) {
      const res = await c.photoPut(created.id, data).expect(400);
      expect(res.body.error.code).toBe("INVALID_PHOTO");
      expect(res.body.error.message).toMatch(/^La foto /);
      expect((await c.photoGet(created.id)).body).toEqual(valid);
    }
  });

  it("Foto demasiado grande: 413 PAYLOAD_TOO_LARGE y no se guarda nada", async () => {
    const created = await c.createOk();
    const sized = (bytes: number) =>
      jpeg({ scan: Buffer.alloc(bytes - jpeg({ scan: [] }).length, 1) });

    const res = await c.photoPut(created.id, sized(MAX_PHOTO_BYTES + 1)).expect(413);

    expect(res.body.error.code).toBe("PAYLOAD_TOO_LARGE");
    expect((await c.get(created.id)).body.fotoEn).toBeNull();
    await c.photoPut(created.id, sized(MAX_PHOTO_BYTES)).expect(200);
  });

  it("Quitar la foto: el accesorio queda sin foto y repetirlo termina bien", async () => {
    const created = await c.createOk();
    await c.photoPut(created.id, smallPhoto("foto-ficticia")).expect(200);

    await c.photoRemove(created.id).expect(204);
    await c.photoRemove(created.id).expect(204);

    expect((await c.get(created.id)).body.fotoEn).toBeNull();
    expect((await c.photoGet(created.id)).status).toBe(404);
  });

  it("Consultar sin foto: 404 NOT_FOUND", async () => {
    const created = await c.createOk();
    const res = await c.photoGet(created.id);
    expect(res.status).toBe(404);
    expect(JSON.parse(res.body.toString()).error.code).toBe("NOT_FOUND");
  });
});

describe("Privacidad de los accesorios", () => {
  it("Accesorio ajeno: 404 NOT_FOUND en todas sus operaciones, también como administrador", async () => {
    const created = await c.createOk({ modelo: "Propio", tipo: "Zapas" });
    await c.photoPut(created.id, smallPhoto("foto-ficticia")).expect(200);
    const before = await c.list();
    const ops = (id: number, cookie: string) => [
      c.get(id, cookie),
      c.edit(id, { modelo: "Otro" }, cookie),
      c.retire(id, "2026-05-01", cookie),
      c.reactivate(id, cookie),
      c.remove(id, cookie),
      c.photoGet(id, cookie),
      c.photoPut(id, smallPhoto("otra"), cookie),
      c.photoRemove(id, cookie),
    ];
    for (const cookie of [c.cookies.berta, c.cookies.admin]) {
      const missing = await Promise.all(ops(999_999, cookie));
      const foreign = await Promise.all(ops(created.id, cookie));
      for (let i = 0; i < foreign.length; i++) {
        expect(foreign[i]!.status).toBe(404);
        expect(foreign[i]!.body).toEqual(missing[i]!.body);
        const body = foreign[i]!.body as Buffer | { error: { code: string } };
        const parsed = Buffer.isBuffer(body) ? JSON.parse(body.toString()) : body;
        expect((parsed as { error: { code: string } }).error.code).toBe("NOT_FOUND");
      }
    }
    expect(await c.list()).toEqual(before);
    expect(await c.list(c.cookies.berta)).toEqual([]);
  });

  it("Tipo ajeno: 404 NOT_FOUND al renombrar o eliminar y cada una ve los suyos", async () => {
    const own = await c.createOk({ tipo: "Zapatillas" });
    const other = await c.createOk({ modelo: "Ficticio", tipo: "Zapatillas" }, c.cookies.berta);
    const ownTypes = await c.types();
    const otherTypes = await c.types(c.cookies.berta);

    for (const res of [
      await c.renameType(own.tipo!.id, { nombre: "Otra" }, c.cookies.berta),
      await c.removeType(own.tipo!.id, c.cookies.berta),
      await c.renameType(other.tipo!.id, { nombre: "Otra" }),
      await c.removeType(other.tipo!.id),
    ]) {
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe("NOT_FOUND");
    }
    expect(await c.types()).toEqual(ownTypes);
    expect(await c.types(c.cookies.berta)).toEqual(otherTypes);
    expect(ownTypes).toHaveLength(1);
    expect(otherTypes).toHaveLength(1);
    expect(ownTypes[0]!.id).not.toBe(otherTypes[0]!.id);
  });

  it("Eliminar la cuenta con accesorios: se borran tipos, accesorios, fotos y asociaciones", async () => {
    const id = await c.t.seed({ email: "carla@example.org" });
    const cookie = await c.t.signIn("carla@example.org");
    const created = await c.createOk({ tipo: "Zapas" }, cookie);
    await c.photoPut(created.id, smallPhoto("foto-ficticia"), cookie).expect(200);
    const route = await c.route({ actividad: "correr" }, { cookie });
    await c.link(route, [created.id], cookie);

    await c.call("post", `/cuentas/${id}/eliminar`, c.cookies.admin)
      .send({ correo: "carla@example.org" })
      .expect(204);

    for (const table of [
      "tipos_accesorio",
      "accesorios",
      "accesorios_actividades",
      "accesorios_fotos",
      "rutas_accesorios",
    ] as const) {
      expect(await c.t.db.selectFrom(table).selectAll().execute()).toEqual([]);
    }
  });

  it("Fallo al guardar un accesorio: no cambia nada y los registros no contienen sus datos", async () => {
    const created = await c.createOk({ modelo: "Ficticio base" });
    const route = await c.route();
    await c.t.db.deleteFrom("registro").execute();
    await sql`CREATE TRIGGER fallo_accessory BEFORE INSERT ON registro FOR EACH ROW
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'secretos'`.execute(c.t.db);
    try {
      const create = await c.create({
        modelo: "Modelo secreto",
        descripcion: "Descripción secreta",
        tipo: "Tipo secreto",
        precioCentimos: 54321,
      });
      expect(create.status).toBe(500);
      expect((await c.list()).map((item) => item.modelo)).toEqual(["Ficticio base"]);

      const edit = await c.edit(created.id, {
        modelo: "Otro secreto",
        descripcion: "Otra descripción secreta",
        precioCentimos: 67890,
      });
      expect(edit.status).toBe(500);
      expect((await c.get(created.id)).body.modelo).toBe("Ficticio base");

      const link = await c.batch({ rutas: [route], anadir: [created.id] });
      expect(link.status).toBe(500);
      expect(await c.routeAccessories(route)).toEqual([]);

      const log = c.t.lines.join("\n");
      for (const secret of ["secreto", "54321", "67890", "Descripción"]) {
        expect(log).not.toContain(secret);
      }
    } finally {
      await sql`DROP TRIGGER fallo_accessory`.execute(c.t.db);
    }
  });
});

describe("Registro de los accesorios", () => {
  it("Vida de un accesorio: cinco entradas, con el modelo anterior y el nuevo y sin importes", async () => {
    const created = await c.createOk({ modelo: "Zapatillas alba", precioCentimos: 12000 });
    await c.edit(created.id, { modelo: "Zapatillas cumbre", precioCentimos: 15000 }).expect(200);
    await c.retire(created.id, "2026-05-01").expect(200);
    await c.reactivate(created.id).expect(200);
    await c.remove(created.id).expect(204);

    const entries = await c.entries();
    expect(entries.map((entry) => entry.suceso)).toEqual([
      "creado",
      "editado",
      "retirado",
      "reactivado",
      "eliminado",
    ]);
    const edit = JSON.parse(entries[1]!.datos!);
    expect(edit).toMatchObject({
      modelo: "Zapatillas cumbre",
      cambios: [
        { campo: "modelo", antes: "Zapatillas alba", despues: "Zapatillas cumbre" },
        { campo: "precio" },
      ],
    });
    const dump = JSON.stringify(entries);
    expect(dump).not.toContain("15000");
    expect(dump).not.toContain("12000");
  });

  it("Editar la descripción: el registro indica el cambio sin guardar el texto anterior ni el nuevo", async () => {
    const oldText = "Descripción secreta anterior";
    const newText = "Descripción secreta nueva";
    const created = await c.createOk({ modelo: "Zapatillas", descripcion: oldText });
    await c.t.db.deleteFrom("registro").execute();

    await c.edit(created.id, { descripcion: newText }).expect(200);

    const entries = await c.entries();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ tipo: "accesorio", suceso: "editado" });
    expect(JSON.parse(entries[0]!.datos!).cambios).toEqual([{ campo: "descripcion" }]);
    const dump = JSON.stringify(entries);
    expect(dump).not.toContain(oldText);
    expect(dump).not.toContain(newText);
  });

  it("Sustitución al editar: PATCH con sustituir anota a quién quita el uso por defecto", async () => {
    const previous = await c.createOk({
      modelo: "Zapatillas viejas",
      tipo: "Zapas",
      actividades: ["correr"],
    });
    const next = await c.createOk({
      modelo: "Zapatillas nuevas",
      tipo: "Zapas",
      actividades: ["caminar"],
    });
    await c.t.db.deleteFrom("registro").execute();

    await c.edit(next.id, { actividades: ["correr"], sustituir: true }).expect(200);

    const entries = await c.entries();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ tipo: "accesorio", suceso: "editado" });
    const datos = JSON.parse(entries[0]!.datos!);
    expect(datos.sustituidos).toEqual([previous.modelo]);
    expect(datos.cambios).toContainEqual({
      campo: "actividades",
      antes: ["caminar"],
      despues: ["correr"],
    });
    expect((await c.get(previous.id)).body.actividades).toEqual([]);
  });

  it("Sustitución en el registro: la entrada indica cuáles han dejado de ser por defecto", async () => {
    const previous = await c.createOk({
      modelo: "Zapatillas alba",
      tipo: "Zapas",
      actividades: ["correr"],
    });
    await c.t.db.deleteFrom("registro").execute();

    await c
      .create({
        modelo: "Zapatillas cumbre",
        tipo: "Zapas",
        actividades: ["correr"],
        sustituir: true,
      })
      .expect(201);

    const [entry] = await c.entries();
    expect(entry).toMatchObject({ tipo: "accesorio", suceso: "creado" });
    expect(JSON.parse(entry!.datos!)).toEqual({
      modelo: "Zapatillas cumbre",
      sustituidos: [previous.modelo],
    });
  });

  it("Sin cambios en accesorios: guardar igual, quitar foto inexistente o lote sin cambios no anota", async () => {
    const created = await c.createOk();
    const route = await c.route();
    await c.link(route, [created.id]);
    await c.t.db.deleteFrom("registro").execute();

    await c
      .edit(created.id, {
        modelo: created.modelo,
        precioCentimos: created.precioCentimos,
        adquirido: created.adquirido,
        actividades: [],
      })
      .expect(200);
    await c.photoRemove(created.id).expect(204);
    await c.batch({ rutas: [route], anadir: [created.id] }).expect(204);

    expect(await c.entries()).toEqual([]);
  });

  it("Fallo al anotar un accesorio: 500 y ningún cambio en la ficha", async () => {
    const created = await c.createOk();
    await c.t.db.deleteFrom("registro").execute();
    await sql`CREATE TRIGGER fallo_accessory BEFORE INSERT ON registro FOR EACH ROW
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'fallo-secreto'`.execute(c.t.db);
    try {
      expect((await c.edit(created.id, { modelo: "Otro" })).status).toBe(500);
      expect((await c.retire(created.id, "2026-05-01")).status).toBe(500);
      expect((await c.photoPut(created.id, smallPhoto("foto-ficticia"))).status).toBe(500);
      expect((await c.get(created.id)).body).toMatchObject({
        modelo: created.modelo,
        retirado: null,
        fotoEn: null,
      });
      expect(c.t.lines.join("\n")).not.toContain("fallo-secreto");
    } finally {
      await sql`DROP TRIGGER fallo_accessory`.execute(c.t.db);
    }
  });

  it("Tipos en el registro: renombrar, unir y eliminar con nombres y accesorios afectados", async () => {
    const first = await c.createOk({ tipo: "Zapas" });
    await c.createOk({ modelo: "Otras", tipo: "Zapatillas" });
    await c.t.db.deleteFrom("registro").execute();

    await c.renameType(first.tipo!.id, { nombre: "Botas" }).expect(200);
    await c.renameType(first.tipo!.id, { nombre: "Zapatillas", unir: true }).expect(200);
    const merged = await c.types();
    await c.removeType(merged[0]!.id).expect(204);

    const entries = await c.entries();
    expect(entries.map((entry) => entry.suceso)).toEqual([
      "tipo_renombrado",
      "tipo_unido",
      "tipo_eliminado",
    ]);
    expect(entries.map((entry) => JSON.parse(entry.datos!))).toEqual([
      { antes: "Zapas", despues: "Botas", accesorios: 1 },
      { antes: "Botas", despues: "Zapatillas", accesorios: 1 },
      { antes: "Zapatillas", accesorios: 2 },
    ]);
  });

  it("Filtrar por accesorios: solo las entradas de tipo accesorio", async () => {
    await c.createOk();
    const route = await c.route();
    await c.call("patch", `/rutas/${route}`).send({ nombre: "Senda" }).expect(200);

    const res = await c.call("get", "/registro?tipo=accesorio").expect(200);

    expect(res.body.entradas.length).toBeGreaterThan(0);
    expect(res.body.entradas.every((entry: { tipo: string }) => entry.tipo === "accesorio")).toBe(true);
  });
});
