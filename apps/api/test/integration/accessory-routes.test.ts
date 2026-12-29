import { sql } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { gpxFile, jsonFile, line } from "../fixtures/tracks.ts";
import {
  type AccessoriesContext,
  accessoriesContext,
} from "./accessories.helpers.ts";

let c: AccessoriesContext;

beforeAll(async () => {
  c = await accessoriesContext();
});
afterAll(() => c.t.close());
beforeEach(() => c.reset());

const routeEdit = (id: number, body: object, cookie?: string) =>
  c.call("patch", `/rutas/${id}`, cookie).send(body);

type Format = "gpx" | "json";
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

const dayStart = (day: string) => new Date(`${day}T10:00:00.000Z`);

describe("Accesorios de una ruta", () => {
  it("Varios accesorios en una ruta: los tres quedan, ordenados y cuentan como salida", async () => {
    const route = await c.route();
    const shoesA = await c.createOk({ modelo: "Zapatillas A", tipo: "Zapatillas" });
    const shoesB = await c.createOk({ modelo: "Zapatillas B", tipo: "Zapatillas" });
    const poles = await c.createOk({ modelo: "Bastones", tipo: "Bastones" });

    const res = await routeEdit(route, {
      accesorios: [shoesA.id, shoesB.id, poles.id],
    }).expect(200);

    expect(res.body.accesorios).toEqual([
      { id: poles.id, modelo: "Bastones", automatico: false },
      { id: shoesA.id, modelo: "Zapatillas A", automatico: false },
      { id: shoesB.id, modelo: "Zapatillas B", automatico: false },
    ]);
    const detail = await c.statistics(route);
    expect(detail.body.ruta.accesorios).toEqual(res.body.accesorios);
    const listed = await c.call("get", "/rutas").expect(200);
    expect(listed.body.rutas[0].accesorios).toEqual(res.body.accesorios);
    for (const id of [shoesA.id, shoesB.id, poles.id]) {
      expect((await c.get(id)).body.uso.salidas).toBe(1);
    }
  });

  it("Accesorios en el listado: una ruta con dos por orden alfabético y otra con lista vacía", async () => {
    const withTwo = await c.route();
    const without = await c.route();
    const shoes = await c.createOk({ modelo: "Zapatillas B" });
    const poles = await c.createOk({ modelo: "Bastones" });
    await routeEdit(withTwo, { accesorios: [shoes.id, poles.id] }).expect(200);

    const res = await c.call("get", "/rutas").expect(200);
    const byId = new Map(
      (res.body.rutas as { id: number; accesorios: unknown }[]).map((route) => [
        route.id,
        route.accesorios,
      ]),
    );

    expect(byId.get(withTwo)).toEqual([
      { id: poles.id, modelo: "Bastones", automatico: false },
      { id: shoes.id, modelo: "Zapatillas B", automatico: false },
    ]);
    expect(byId.get(without)).toEqual([]);
  });

  it("Accesorio ajeno en una ruta propia: 404 NOT_FOUND en edición y lote sin cambios", async () => {
    const own = await c.route();
    const foreign = await c.createOk({ modelo: "Ajena" }, c.cookies.berta);
    const before = await c.row(own);

    const missing = await routeEdit(own, { accesorios: [999_999] }).expect(404);
    for (const res of [
      await routeEdit(own, { accesorios: [foreign.id] }),
      await c.batch({ rutas: [own], anadir: [foreign.id] }),
    ]) {
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe("NOT_FOUND");
      expect(res.body).toEqual(missing.body);
    }
    expect(await c.row(own)).toEqual(before);
    expect(await c.routeAccessories(own)).toEqual([]);
  });
});

describe("Asignación automática", () => {
  it("Accesorios de su actividad: la ruta recibe solo el de correr, como automático", async () => {
    const shoes = await c.createOk({
      modelo: "Zapatillas",
      tipo: "Zapatillas",
      actividades: ["correr"],
    });
    const poles = await c.createOk({
      modelo: "Bastones",
      tipo: "Bastones",
      actividades: ["senderismo"],
    });

    const route = await c.route({ actividad: "correr" });

    expect(await c.routeAccessories(route)).toEqual([
      { id: shoes.id, modelo: "Zapatillas", automatico: true },
    ]);
    expect(poles.id).not.toBe(shoes.id);
  });

  it("Ruta anterior a la adquisición: no la recibe; la del mismo día sí", async () => {
    const shoes = await c.createOk({
      modelo: "Zapatillas",
      tipo: "Zapatillas",
      actividades: ["correr"],
      adquirido: "2026-05-01",
    });

    const before = await c.route(
      { actividad: "correr" },
      { points: line(61, 2, 1, -39600) },
    );
    const sameDay = await c.route(
      { actividad: "correr" },
      { points: line(61, 2, 1, 0) },
    );
    // 23:30 UTC del 30 de abril es ya 1 de mayo en Madrid: mismo día de la adquisición.
    const madridSameDay = await c.route(
      { actividad: "correr" },
      { points: line(61, 2, 1, -30600) },
    );
    // 22:30 UTC del 1 de mayo es ya 2 de mayo en Madrid: posterior a la adquisición.
    const madridNextDay = await c.route(
      { actividad: "correr" },
      { points: line(61, 2, 1, 52200) },
    );

    expect(await c.routeAccessories(before)).toEqual([]);
    expect(await c.routeAccessories(sameDay)).toEqual([
      { id: shoes.id, modelo: "Zapatillas", automatico: true },
    ]);
    expect(await c.routeAccessories(madridSameDay)).toEqual([
      { id: shoes.id, modelo: "Zapatillas", automatico: true },
    ]);
    expect(await c.routeAccessories(madridNextDay)).toEqual([
      { id: shoes.id, modelo: "Zapatillas", automatico: true },
    ]);
  });

  it("Cambiar después el uso por defecto: las rutas existentes lo conservan y las nuevas no lo reciben", async () => {
    const shoes = await c.createOk({
      modelo: "Zapatillas",
      tipo: "Zapatillas",
      actividades: ["correr"],
    });
    const route = await c.route({ actividad: "correr" });
    expect(await c.routeAccessories(route)).toHaveLength(1);

    await c.edit(shoes.id, { actividades: [] }).expect(200);
    const later = await c.route({ actividad: "correr" });

    expect(await c.routeAccessories(route)).toEqual([
      { id: shoes.id, modelo: "Zapatillas", automatico: true },
    ]);
    expect(await c.routeAccessories(later)).toEqual([]);
  });
});

describe("Accesorios en lote", () => {
  it("Añadir y quitar accesorios: las tres rutas cambian y conservan los demás", async () => {
    const [r1, r2, r3] = await Promise.all([c.route(), c.route(), c.route()]);
    const add = await c.createOk({ modelo: "Zuecas" });
    const remove = await c.createOk({ modelo: "Botas" });
    const keep = await c.createOk({ modelo: "Calcetines" });
    await c.link(r1, [remove.id, keep.id]);
    await c.link(r2, [remove.id]);
    await c.link(r3, [remove.id]);

    await c
      .batch({
        rutas: [r1, r2, r3],
        anadir: [add.id],
        quitar: [remove.id],
      })
      .expect(204);

    for (const route of [r1, r2, r3]) {
      const list = await c.routeAccessories(route);
      const expected = route === r1 ? [keep.id, add.id] : [add.id];
      expect(list.map((item) => item.id).sort((a, b) => a - b)).toEqual(
        expected.sort((a, b) => a - b),
      );
      expect(list.find((item) => item.id === add.id)).toMatchObject({ automatico: false });
      expect(list.some((item) => item.id === remove.id)).toBe(false);
    }
  });

  it("Accesorio que ya estaba: sigue una sola vez y como automático", async () => {
    const shoes = await c.createOk({
      modelo: "Zapatillas",
      tipo: "Zapatillas",
      actividades: ["correr"],
    });
    const route = await c.route({ actividad: "correr" });
    expect(await c.routeAccessories(route)).toEqual([
      { id: shoes.id, modelo: "Zapatillas", automatico: true },
    ]);

    await c.batch({ rutas: [route], anadir: [shoes.id] }).expect(204);

    expect(await c.routeAccessories(route)).toEqual([
      { id: shoes.id, modelo: "Zapatillas", automatico: true },
    ]);
  });

  it("Ruta no disponible en el lote de accesorios: 409 ROUTES_UNAVAILABLE y no cambia ninguna", async () => {
    const own = await c.route();
    const foreign = await c.route({}, { cookie: c.cookies.berta });
    const deleted = await c.route();
    await c.trash([deleted]).expect(204);
    const accessory = await c.createOk({ modelo: "Zuecas" });
    const bodies: unknown[] = [];

    for (const other of [999_999, foreign, deleted]) {
      const res = await c
        .batch({ rutas: [own, other], anadir: [accessory.id] })
        .expect(409);
      expect(res.body.error.code).toBe("ROUTES_UNAVAILABLE");
      bodies.push(res.body);
    }

    expect(new Set(bodies.map((body) => JSON.stringify(body))).size).toBe(1);
    expect(await c.routeAccessories(own)).toEqual([]);
    expect(await c.routeAccessories(foreign)).toEqual([]);
  });

  it("Lote de accesorios no válido: 101 rutas, nada que cambiar o el mismo accesorio en ambos lados responden 400", async () => {
    const accessory = await c.createOk({ modelo: "Zuecas" });
    const route = await c.route();
    for (const body of [
      { rutas: Array.from({ length: 101 }, (_, i) => i + 1), anadir: [accessory.id] },
      { rutas: [route], anadir: [], quitar: [] },
      { rutas: [route] },
      { rutas: [route], anadir: [accessory.id], quitar: [accessory.id] },
    ]) {
      const res = await c.batch(body).expect(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    }
    expect(await c.routeAccessories(route)).toEqual([]);
  });
});

describe("Accesorio retirado en una ruta", () => {
  it("Ruta posterior a la retirada: 409 ACCESSORY_RETIRED en edición y lote sin cambios", async () => {
    const accessory = await c.createOk({ modelo: "Botas" });
    await c.retire(accessory.id, "2026-05-01").expect(200);
    const later = await c.route({}, { points: line(61, 2, 1, 86400) });
    // 22:30 UTC del 1 de mayo es 2 de mayo en Madrid: posterior a la retirada.
    const boundary = await c.route({}, { points: line(61, 2, 1, 52200) });

    for (const route of [later, boundary]) {
      for (const res of [
        await routeEdit(route, { accesorios: [accessory.id] }),
        await c.batch({ rutas: [route], anadir: [accessory.id] }),
      ]) {
        expect(res.status).toBe(409);
        expect(res.body.error.code).toBe("ACCESSORY_RETIRED");
      }
      expect(await c.routeAccessories(route)).toEqual([]);
    }
  });

  it("Ruta anterior a la retirada: la del mismo día de su retirada lo recibe", async () => {
    const accessory = await c.createOk({ modelo: "Botas", adquirido: "2026-01-01" });
    await c.retire(accessory.id, "2026-05-01").expect(200);
    const sameDay = await c.route({}, { points: line(61, 2, 1, 0) });
    // 23:30 UTC del 30 de abril es 1 de mayo en Madrid, el día de la retirada.
    const madridSameDay = await c.route({}, { points: line(61, 2, 1, -30600) });

    await routeEdit(sameDay, { accesorios: [accessory.id] }).expect(200);
    await routeEdit(madridSameDay, { accesorios: [accessory.id] }).expect(200);

    expect(await c.routeAccessories(sameDay)).toEqual([
      { id: accessory.id, modelo: "Botas", automatico: false },
    ]);
    expect(await c.routeAccessories(madridSameDay)).toEqual([
      { id: accessory.id, modelo: "Botas", automatico: false },
    ]);
  });

  it("Retirado que ya estaba: retirarlo antes de una ruta que lo tiene no impide guardar la ruta", async () => {
    const accessory = await c.createOk({ modelo: "Botas", adquirido: "2026-01-01" });
    const route = await c.route();
    await c.link(route, [accessory.id]);
    await c.retire(accessory.id, "2026-04-01").expect(200);

    await routeEdit(route, { nombre: "Otra senda" }).expect(200);

    expect(await c.routeAccessories(route)).toEqual([
      { id: accessory.id, modelo: "Botas", automatico: false },
    ]);
    expect((await c.row(route))!.nombre).toBe("Otra senda");
  });
});

describe("Añadir a rutas anteriores", () => {
  it("Contar y añadir: 150 rutas cumplen, 10 ya lo tienen y 140 lo reciben a mano", async () => {
    const accessory = await c.createOk({ modelo: "Zapatillas", adquirido: "2026-01-01" });
    const ids = await c.seedRoutes(150, { inicio: () => dayStart("2026-05-01") });
    await c.t.db
      .insertInto("rutas_accesorios")
      .values(
        ids.slice(0, 10).map((ruta_id) => ({
          ruta_id,
          accesorio_id: accessory.id,
          automatico: false,
        })),
      )
      .execute();

    const count = await c.previous(accessory.id, "2026-05-01", ["correr"]).expect(200);
    expect(count.body).toEqual({ rutas: 140 });
    const added = await c.addPrevious(accessory.id, "2026-05-01", ["correr"]).expect(200);
    expect(added.body).toEqual({ rutas: 140 });

    const links = await c.t.db
      .selectFrom("rutas_accesorios")
      .selectAll()
      .where("accesorio_id", "=", accessory.id)
      .execute();
    expect(links).toHaveLength(150);
    expect(links.every((link) => !link.automatico)).toBe(true);
    expect((await c.get(accessory.id)).body.uso.salidas).toBe(150);
  });

  it("Rutas que no cumplen: otra actividad, día anterior, papelera u otra cuenta no cambian ni se cuentan", async () => {
    const accessory = await c.createOk({ modelo: "Zapatillas", adquirido: "2026-01-01" });
    const before = dayStart("2026-04-30");
    const [included] = await c.seedRoutes(1, { inicio: () => dayStart("2026-05-01") });
    // 23:30 UTC del 30 de abril es 1 de mayo en Madrid: entra en «desde» solo en Madrid.
    const [includedMadridDay] = await c.seedRoutes(1, {
      inicio: () => new Date("2026-04-30T23:30:00.000Z"),
    });
    // 22:30 UTC del 1 de mayo es 2 de mayo en Madrid: también entra, porque no hay fin.
    const [laterDay] = await c.seedRoutes(1, {
      inicio: () => new Date("2026-05-01T22:30:00.000Z"),
    });
    const [otherActivity, beforeDay, trashed] = [
      (await c.seedRoutes(1, { actividad: "caminar", inicio: () => dayStart("2026-05-01") }))[0]!,
      (await c.seedRoutes(1, { inicio: () => before }))[0]!,
      (await c.seedRoutes(1, { inicio: () => dayStart("2026-05-01"), eliminada: true }))[0]!,
    ];
    const [foreign] = await c.seedRoutes(1, {
      accountId: c.ids.berta,
      inicio: () => dayStart("2026-05-01"),
    });

    const count = await c.previous(accessory.id, "2026-05-01", ["correr"]).expect(200);
    expect(count.body).toEqual({ rutas: 3 });
    const added = await c.addPrevious(accessory.id, "2026-05-01", ["correr"]).expect(200);
    expect(added.body).toEqual({ rutas: 3 });

    for (const id of [included, includedMadridDay, laterDay]) {
      expect(await c.routeAccessories(id!)).toHaveLength(1);
    }
    for (const id of [otherActivity, beforeDay, trashed]) {
      expect(await c.routeAccessories(id)).toEqual([]);
    }
    const foreignRows = await c.t.db
      .selectFrom("rutas_accesorios")
      .selectAll()
      .where("ruta_id", "=", foreign!)
      .execute();
    expect(foreignRows).toEqual([]);
  });

  it("Rutas anteriores de un retirado: solo llega hasta el final del día de su retirada", async () => {
    const accessory = await c.createOk({ modelo: "Botas", adquirido: "2026-01-01" });
    await c.retire(accessory.id, "2026-05-01").expect(200);
    const [sameDay] = await c.seedRoutes(1, { inicio: () => dayStart("2026-05-01") });
    const [later] = await c.seedRoutes(1, { inicio: () => dayStart("2026-05-02") });
    // 23:30 UTC del 30 de abril es 1 de mayo en Madrid; 22:30 UTC del 1 de mayo es 2 de mayo.
    const [beforeMidnight] = await c.seedRoutes(1, {
      inicio: () => new Date("2026-04-30T23:30:00.000Z"),
    });
    const [afterMidnight] = await c.seedRoutes(1, {
      inicio: () => new Date("2026-05-01T22:30:00.000Z"),
    });

    const count = await c.previous(accessory.id, "2026-05-01", ["correr"]).expect(200);
    expect(count.body).toEqual({ rutas: 2 });
    const added = await c.addPrevious(accessory.id, "2026-05-01", ["correr"]).expect(200);
    expect(added.body).toEqual({ rutas: 2 });

    expect(await c.routeAccessories(sameDay!)).toHaveLength(1);
    expect(await c.routeAccessories(beforeMidnight!)).toHaveLength(1);
    expect(await c.routeAccessories(later!)).toEqual([]);
    expect(await c.routeAccessories(afterMidnight!)).toEqual([]);
  });

  it("Rutas anteriores de otra cuenta: 404 con accesorio ajeno y las rutas ajenas nunca cuentan", async () => {
    const own = await c.createOk({ modelo: "Propio", adquirido: "2026-01-01" });
    const [ownRoute] = await c.seedRoutes(1, { inicio: () => dayStart("2026-05-01") });
    const [foreignRoute] = await c.seedRoutes(1, {
      accountId: c.ids.berta,
      inicio: () => dayStart("2026-05-01"),
    });

    for (const res of [
      await c.previous(own.id, "2026-05-01", ["correr"], c.cookies.berta),
      await c.addPrevious(own.id, "2026-05-01", ["correr"], c.cookies.berta),
    ]) {
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe("NOT_FOUND");
    }
    const count = await c.previous(own.id, "2026-05-01", ["correr"]).expect(200);
    expect(count.body).toEqual({ rutas: 1 });
    await c.addPrevious(own.id, "2026-05-01", ["correr"]).expect(200);
    expect(await c.routeAccessories(ownRoute!)).toHaveLength(1);
    expect(await c.routeAccessories(foreignRoute!)).toEqual([]);
  });

  it("Lote de accesorios en el registro: 2 rutas cambiadas y después 140 rutas anteriores", async () => {
    const first = await c.createOk({ modelo: "Zapatillas", adquirido: "2026-01-01" });
    const second = await c.createOk({ modelo: "Bastones", adquirido: "2026-01-01" });
    const [r1, r2, r3] = await Promise.all([
      c.route({ actividad: "caminar" }),
      c.route({ actividad: "caminar" }),
      c.route({ actividad: "caminar" }),
    ]);
    await c.link(r1, [first.id]);
    await c.t.db.deleteFrom("registro").execute();

    await c.batch({ rutas: [r1, r2, r3], anadir: [first.id] }).expect(204);
    const entries = await c.entries();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ tipo: "accesorio", suceso: "lote" });
    expect(JSON.parse(entries[0]!.datos!)).toEqual({
      anadidos: [first.modelo],
      quitados: [],
    });
    expect(await c.routesOfEntry(entries[0]!.id)).toHaveLength(2);

    await c.seedRoutes(140, { inicio: () => dayStart("2026-05-01") });
    await c.addPrevious(second.id, "2026-05-01", ["correr"]).expect(200);

    const all = await c.entries();
    expect(all).toHaveLength(2);
    expect(JSON.parse(all[1]!.datos!)).toEqual({
      anadidos: [second.modelo],
      quitados: [],
    });
    expect(await c.routesOfEntry(all[1]!.id)).toHaveLength(140);
  });
});

describe("Editar los accesorios de una ruta", () => {
  it("Cambiar solo los accesorios: queda exactamente la lista y conserva las marcas", async () => {
    const auto = await c.createOk({
      modelo: "Zapatillas auto",
      tipo: "Zapatillas",
      actividades: ["correr"],
    });
    const manual = await c.createOk({ modelo: "Reloj" });
    const added = await c.createOk({ modelo: "Gorra" });
    const route = await c.route({
      actividad: "correr",
      nombre: "Senda",
      notas: "Notas",
    });
    await routeEdit(route, { accesorios: [auto.id, manual.id] }).expect(200);
    expect(await c.routeAccessories(route)).toEqual([
      { id: manual.id, modelo: "Reloj", automatico: false },
      { id: auto.id, modelo: "Zapatillas auto", automatico: true },
    ]);

    const res = await routeEdit(route, { accesorios: [auto.id, added.id] }).expect(200);

    expect(res.body.accesorios).toEqual([
      { id: added.id, modelo: "Gorra", automatico: false },
      { id: auto.id, modelo: "Zapatillas auto", automatico: true },
    ]);
    expect(res.body).toMatchObject({
      nombre: "Senda",
      notas: "Notas",
      actividad: "correr",
    });
  });

  it("Accesorios al corregir la actividad: pone los nuevos automáticos y respeta los manuales", async () => {
    const boots = await c.createOk({
      modelo: "Botas",
      tipo: "Botas",
      actividades: ["caminar"],
    });
    const watch = await c.createOk({ modelo: "Reloj" });
    const shoes = await c.createOk({
      modelo: "Zapatillas",
      tipo: "Zapatillas",
      actividades: ["correr"],
    });
    const route = await c.route({
      actividad: "caminar",
      points: line(61, 2, 1, 0),
    });
    await routeEdit(route, { accesorios: [boots.id, watch.id] }).expect(200);
    expect(await c.routeAccessories(route)).toEqual([
      { id: boots.id, modelo: "Botas", automatico: true },
      { id: watch.id, modelo: "Reloj", automatico: false },
    ]);
    await c.t.db.deleteFrom("registro").execute();

    await routeEdit(route, { actividad: "correr" }).expect(200);

    expect(await c.routeAccessories(route)).toEqual([
      { id: watch.id, modelo: "Reloj", automatico: false },
      { id: shoes.id, modelo: "Zapatillas", automatico: true },
    ]);
    const entries = await c.entries();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ tipo: "ruta", suceso: "editada" });
    const datos = JSON.parse(entries[0]!.datos ?? (await c.routesOfEntry(entries[0]!.id))[0]!.datos!);
    expect(datos.cambios).toEqual([
      { campo: "actividad", antes: "caminar", despues: "correr" },
      {
        campo: "accesorios",
        antes: ["Botas", "Reloj"],
        despues: ["Reloj", "Zapatillas"],
      },
    ]);
  });

  it("Accesorio por defecto que ya estaba a mano: sigue una sola vez y como puesto a mano", async () => {
    const shoes = await c.createOk({
      modelo: "Zapatillas",
      tipo: "Zapatillas",
      actividades: ["correr"],
    });
    const route = await c.route({ actividad: "caminar", points: line(61, 2, 1, 0) });
    await routeEdit(route, { accesorios: [shoes.id] }).expect(200);

    await routeEdit(route, { actividad: "correr" }).expect(200);

    expect(await c.routeAccessories(route)).toEqual([
      { id: shoes.id, modelo: "Zapatillas", automatico: false },
    ]);
  });

  it("Actividad y accesorios a la vez: manda la lista y solo son automáticos los de la nueva actividad", async () => {
    const boots = await c.createOk({
      modelo: "Botas",
      tipo: "Botas",
      actividades: ["caminar"],
    });
    const watch = await c.createOk({ modelo: "Reloj" });
    const shoes = await c.createOk({
      modelo: "Zapatillas",
      tipo: "Zapatillas",
      actividades: ["correr"],
    });
    const route = await c.route({ actividad: "caminar", points: line(61, 2, 1, 0) });
    await routeEdit(route, { accesorios: [boots.id, watch.id] }).expect(200);

    await routeEdit(route, {
      actividad: "correr",
      accesorios: [shoes.id, boots.id, watch.id],
    }).expect(200);

    expect(await c.routeAccessories(route)).toEqual([
      { id: boots.id, modelo: "Botas", automatico: false },
      { id: watch.id, modelo: "Reloj", automatico: false },
      { id: shoes.id, modelo: "Zapatillas", automatico: true },
    ]);
  });

  it("Misma actividad con accesorios: si han cambiado los por defecto, los de la ruta no cambian", async () => {
    const first = await c.createOk({
      modelo: "Primeras",
      tipo: "Zapatillas",
      actividades: ["correr"],
    });
    const route = await c.route({ actividad: "correr" });
    expect(await c.routeAccessories(route)).toEqual([
      { id: first.id, modelo: "Primeras", automatico: true },
    ]);
    await c.createOk({
      modelo: "Segundas",
      tipo: "Zapatillas",
      actividades: ["correr"],
      sustituir: true,
    });

    await routeEdit(route, { actividad: "correr" }).expect(200);

    expect(await c.routeAccessories(route)).toEqual([
      { id: first.id, modelo: "Primeras", automatico: true },
    ]);
  });

  it("Misma actividad con la lista: conserva las marcas y el accesorio nuevo queda manual", async () => {
    const first = await c.createOk({
      modelo: "Alfa",
      tipo: "Zapatillas",
      actividades: ["correr"],
    });
    const route = await c.route({ actividad: "correr" });
    expect(await c.routeAccessories(route)).toEqual([
      { id: first.id, modelo: "Alfa", automatico: true },
    ]);
    const second = await c.createOk({
      modelo: "Beta",
      tipo: "Zapatillas",
      actividades: ["correr"],
      sustituir: true,
    });

    const res = await routeEdit(route, {
      actividad: "correr",
      accesorios: [first.id, second.id],
    }).expect(200);

    expect(res.body.accesorios).toEqual([
      { id: first.id, modelo: "Alfa", automatico: true },
      { id: second.id, modelo: "Beta", automatico: false },
    ]);
    expect(await c.routeAccessories(route)).toEqual(res.body.accesorios);
  });

  it("Accesorios con el mismo modelo: sustituir uno por otro queda anotado como cambio", async () => {
    const first = await c.createOk({ modelo: "Zapatillas" });
    const second = await c.createOk({ modelo: "Zapatillas" });
    const route = await c.route();
    await routeEdit(route, { accesorios: [first.id] }).expect(200);
    await c.t.db.deleteFrom("registro").execute();

    await routeEdit(route, { accesorios: [second.id] }).expect(200);

    const entries = await c.entries();
    expect(entries).toHaveLength(1);
    const row = (await c.routesOfEntry(entries[0]!.id))[0]!;
    expect(JSON.parse(rowsDatos(row.datos!)).cambios).toContainEqual({
      campo: "accesorios",
      antes: ["Zapatillas"],
      despues: ["Zapatillas"],
    });
  });
});

function rowsDatos(datos: string) {
  return datos;
}

describe("Accesorios al importar", () => {
  it("Importar desde la app con accesorios por defecto: la respuesta mantiene su forma", async () => {
    const poles = await c.createOk({
      modelo: "Bastones",
      tipo: "Bastones",
      actividades: ["senderismo"],
    });
    const res = await c.upload(jsonFile(line(), { actividad: "senderismo" }), {
      userAgent: "TolochaTracks/0.14.0",
    });
    expect(res.status).toBe(200);
    const route = res.body.resultados[0];
    expect(Object.keys(route.ruta).sort()).toEqual([
      "actividad",
      "distanciaMetros",
      "id",
      "inicio",
      "tiempoActivoSegundos",
    ]);
    expect(route.ruta.id).toBeDefined();
    expect(await c.routeAccessories(route.ruta.id)).toEqual([
      { id: poles.id, modelo: "Bastones", automatico: true },
    ]);
  });

  it("Varias rutas en un archivo: cada una recibe los accesorios por defecto de su actividad", async () => {
    const running = await c.createOk({
      modelo: "Zapatillas",
      tipo: "Zapatillas",
      actividades: ["correr"],
    });
    const cycling = await c.createOk({
      modelo: "Bicicleta",
      tipo: "Bicis",
      actividades: ["bicicleta"],
    });
    const file = gpxFile([
      { type: "running", segments: [line(61, 2, 1, 0)] },
      { type: "cycling", segments: [line(61, 2, 1, 3600)] },
    ]);

    const results = await c.results(file);

    expect(await c.routeAccessories(results[0]!.ruta!.id)).toEqual([
      { id: running.id, modelo: "Zapatillas", automatico: true },
    ]);
    expect(await c.routeAccessories(results[1]!.ruta!.id)).toEqual([
      { id: cycling.id, modelo: "Bicicleta", automatico: true },
    ]);
  });

  it("Reemplazar conserva los accesorios: ni a petición ni por prioridad del JSON se tocan", async () => {
    const auto = await c.createOk({
      modelo: "Auto",
      tipo: "Zapatillas",
      actividades: ["correr"],
    });
    const manual = await c.createOk({ modelo: "Manual" });
    const route = await c.route({ actividad: "correr" });
    expect(await c.routeAccessories(route)).toHaveLength(1);
    await routeEdit(route, { accesorios: [manual.id] }).expect(200);
    const row = (await c.row(route))!;

    const file = jsonFile(line(), { actividad: "correr", id: row.app_id });
    const [replaced] = await c.results(file, { replace: route });

    expect(replaced!.estado).toBe("reemplazada");
    expect(await c.routeAccessories(route)).toEqual([
      { id: manual.id, modelo: "Manual", automatico: false },
    ]);
    expect(auto.id).not.toBe(manual.id);

    // Prioridad del JSON sobre un GPX distinto.
    const gpxPoints = line(61, 2, 1, 7200);
    const gpxId = (
      await c.results(gpxFile([{ type: "running", segments: [gpxPoints] }]))
    )[0]!.ruta!.id;
    await routeEdit(gpxId, { accesorios: [manual.id] }).expect(200);
    const [priority] = await c.results(
      jsonFile(gpxPoints, { actividad: "correr", id: "prioridad-json" }),
    );
    expect(priority!.estado).toBe("reemplazada");
    expect(await c.routeAccessories(gpxId)).toEqual([
      { id: manual.id, modelo: "Manual", automatico: false },
    ]);
  });

  it("Reemplazar con otra actividad: cambia la actividad y conserva los accesorios", async () => {
    const auto = await c.createOk({
      modelo: "Zapatillas",
      tipo: "Zapatillas",
      actividades: ["correr"],
    });
    await c.createOk({
      modelo: "Bastones",
      tipo: "Bastones",
      actividades: ["caminar"],
    });
    const route = await c.route({ actividad: "correr" });
    expect(await c.routeAccessories(route)).toEqual([
      { id: auto.id, modelo: "Zapatillas", automatico: true },
    ]);
    const row = (await c.row(route))!;

    await c.results(jsonFile(line(), { actividad: "caminar", id: row.app_id }), {
      replace: route,
    });

    expect((await c.row(route))!.actividad).toBe("caminar");
    expect(await c.routeAccessories(route)).toEqual([
      { id: auto.id, modelo: "Zapatillas", automatico: true },
    ]);
  });

  it("Restaurar con un archivo y accesorios: vuelve con el que tenía y sin ningún otro", async () => {
    const kept = await c.createOk({ modelo: "Propio", adquirido: "2026-01-01" });
    const gpxId = (await c.results(gpxFile([{ type: "hiking", segments: [line()] }])))[0]!.ruta!.id;
    await routeEdit(gpxId, { accesorios: [kept.id] }).expect(200);
    await c.trash([gpxId]).expect(204);
    await c.createOk({
      modelo: "Nuevo por defecto",
      tipo: "Bastones",
      actividades: ["senderismo"],
    });

    await c.results(jsonFile(line(), { actividad: "senderismo" }), { restore: gpxId });

    expect(await c.routeAccessories(gpxId)).toEqual([
      { id: kept.id, modelo: "Propio", automatico: false },
    ]);
  });

  it("Repetida con accesorios por defecto: la ruta guardada no lo recibe", async () => {
    const file = jsonFile(line(), { actividad: "correr" });
    const route = (await c.results(file))[0]!.ruta!.id;
    await c.createOk({
      modelo: "Zapatillas",
      tipo: "Zapatillas",
      actividades: ["correr"],
    });

    const [repeated] = await c.results(file);

    expect(repeated!.estado).toBe("repetida");
    expect(await c.routeAccessories(route)).toEqual([]);
  });
});

describe("Papelera y descargas", () => {
  it("Accesorios de una ruta restaurada: vuelve con el que queda y su marca", async () => {
    const automatic = await c.createOk({
      modelo: "Automático",
      tipo: "Zapatillas",
      actividades: ["correr"],
    });
    const manual = await c.createOk({ modelo: "Manual" });
    const route = await c.route({ actividad: "correr" });
    await routeEdit(route, { accesorios: [automatic.id, manual.id] }).expect(200);
    await c.trash([route]).expect(204);
    const trashed = await c.call("get", "/papelera").expect(200);
    expect(trashed.body.rutas[0].accesorios).toEqual([
      { id: automatic.id, modelo: "Automático", automatico: true },
      { id: manual.id, modelo: "Manual", automatico: false },
    ]);
    await c.remove(manual.id).expect(204);

    await c.restore([route]).expect(204);

    expect(await c.routeAccessories(route)).toEqual([
      { id: automatic.id, modelo: "Automático", automatico: true },
    ]);
  });

  it("Descargar una ruta con accesorios: ni GPX ni JSON contienen sus datos", async () => {
    const accessory = await c.createOk({
      modelo: "Modelo Secreto",
      descripcion: "Descripción secreta",
      tipo: "Tipo Secreto",
      precioCentimos: 98765,
    });
    const route = await c.route();
    await c.link(route, [accessory.id]);

    for (const format of ["gpx", "json"] as const) {
      const res = await download(route, format);
      expect(res.status).toBe(200);
      const text = (res.body as Buffer).toString("utf8");
      for (const secret of [
        "Modelo Secreto",
        "Descripción secreta",
        "Tipo Secreto",
        "98765",
        "987.65",
        "987,65",
      ]) {
        expect(text).not.toContain(secret);
      }
    }
  });

  it("Importar en otra cuenta una ruta con accesorios: no se crea ninguno y recibe sus por defecto", async () => {
    const secret = await c.createOk({
      modelo: "Modelo Secreto",
      tipo: "Tipo Secreto",
      precioCentimos: 98765,
    });
    const route = await c.route({ actividad: "correr" });
    await c.link(route, [secret.id]);
    const json = (await download(route, "json")).body as Buffer;
    const ownDefault = await c.createOk(
      {
        modelo: "Zapatillas Berta",
        tipo: "Zapatillas",
        actividades: ["correr"],
      },
      c.cookies.berta,
    );

    const [result] = await c.results(json, { cookie: c.cookies.berta });

    expect(result!.estado).toBe("importada");
    expect(
      (await c.list(c.cookies.berta)).map((item) => item.modelo).sort(),
    ).toEqual([ownDefault.modelo]);
    expect(await c.routeAccessories(result!.ruta!.id)).toEqual([
      { id: ownDefault.id, modelo: "Zapatillas Berta", automatico: true },
    ]);
  });
});

describe("Registro de accesorios en rutas", () => {
  it("Cambiar los accesorios de una ruta: una sola entrada con el antes y el después de actividad y accesorios", async () => {
    await c.createOk({
      modelo: "Botas",
      tipo: "Botas",
      actividades: ["caminar"],
    });
    await c.createOk({
      modelo: "Zapatillas",
      tipo: "Zapatillas",
      actividades: ["correr"],
    });
    const route = await c.route({
      actividad: "caminar",
      points: line(61, 2, 1, 0),
    });
    await c.t.db.deleteFrom("registro").execute();

    await routeEdit(route, { actividad: "correr" }).expect(200);

    const entries = await c.entries();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ tipo: "ruta", suceso: "editada" });
    const row = (await c.routesOfEntry(entries[0]!.id))[0]!;
    expect(JSON.parse(row.datos!).cambios).toEqual([
      { campo: "actividad", antes: "caminar", despues: "correr" },
      {
        campo: "accesorios",
        antes: ["Botas"],
        despues: ["Zapatillas"],
      },
    ]);
  });

  it("Accesorios por defecto en el registro: solo existe la entrada de la importación", async () => {
    await c.createOk({
      modelo: "Zapatillas",
      tipo: "Zapatillas",
      actividades: ["correr"],
    });
    await c.t.db.deleteFrom("registro").execute();

    const file = jsonFile(line(), { actividad: "correr" });
    const [result] = await c.results(file);

    expect(result!.ruta).not.toBeNull();
    expect(await c.routeAccessories(result!.ruta!.id)).toHaveLength(1);
    const entries = await c.entries();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ tipo: "importacion", suceso: "importar" });
  });

  it("Lote de accesorios de rutas eliminadas: conserva solo la fecha y la actividad de cada una", async () => {
    const accessory = await c.createOk({ modelo: "Zapatillas", adquirido: "2026-01-01" });
    const ids = await c.seedRoutes(2, { inicio: () => dayStart("2026-05-01") });
    await c.t.db.deleteFrom("registro").execute();
    await c.batch({ rutas: ids, anadir: [accessory.id] }).expect(204);
    const [entry] = await c.entries();
    expect(entry).toMatchObject({ tipo: "accesorio", suceso: "lote" });
    const before = await c.routesOfEntry(entry!.id);
    expect(before).toHaveLength(2);
    expect(before.every((row) => row.nombre && row.datos && row.ruta_id !== null)).toBe(true);

    await c.trash(ids).expect(204);
    await c.call("delete", "/papelera").expect(200);

    const after = await c.routesOfEntry(entry!.id);
    expect(after).toHaveLength(2);
    for (const row of after) {
      expect(row).toMatchObject({
        ruta_id: null,
        nombre: null,
        datos: null,
        actividad: "correr",
      });
      expect(row.inicio).toEqual(expect.any(Date));
      expect(row.inicio!.toISOString()).toBe(dayStart("2026-05-01").toISOString());
    }
    const stored = (await c.entries()).find((item) => item.id === entry!.id)!;
    expect(stored.datos).toBeNull();
    expect(stored.fecha).toEqual(expect.any(Date));
  });
});

describe("Fallo de la asociación", () => {
  it("Fallo al guardar una asociación: no cambia nada y los registros no contienen modelos", async () => {
    const accessory = await c.createOk({ modelo: "Modelo secreto" });
    const route = await c.route();
    await sql`CREATE TRIGGER fallo_accessory BEFORE INSERT ON registro FOR EACH ROW
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'fallo'`.execute(c.t.db);
    try {
      expect((await c.batch({ rutas: [route], anadir: [accessory.id] })).status).toBe(500);
      expect(await c.routeAccessories(route)).toEqual([]);
      expect(c.t.lines.join("\n")).not.toContain("secreto");
    } finally {
      await sql`DROP TRIGGER fallo_accessory`.execute(c.t.db);
    }
  });
});
