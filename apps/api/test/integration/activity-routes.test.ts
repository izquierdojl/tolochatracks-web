import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { TRASH_MS } from "../../src/tracks/scope.ts";
import { purgeExpired } from "../../src/tracks/trash.ts";
import { gpxFile, line } from "../fixtures/tracks.ts";
import { type ActivityContext, activityContext } from "./activity.helpers.ts";

let c: ActivityContext;

beforeAll(async () => {
  c = await activityContext();
});
afterAll(() => c.t.close());
beforeEach(() => c.reset());

const clearRegistry = async () => {
  await c.t.drain();
  await c.t.db.deleteFrom("registro").execute();
};

describe("Registro de los cambios en rutas", () => {
  it("Editar una ruta: antes y después de nombre, actividad y etiquetas, y que cambiaron las notas sin su texto", async () => {
    const id = await c.route({ nombre: "Senda", actividad: "correr", etiquetas: ["Monte"] });
    await c.edit(id, { notas: "nota inicial secreta" }).expect(200);
    await clearRegistry();

    await c
      .edit(id, {
        nombre: "Subida",
        actividad: "caminar",
        etiquetas: ["Pirineos"],
        notas: "nota nueva secreta",
      })
      .expect(200);

    const entries = await c.entries();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ tipo: "ruta", suceso: "editada", error: 0 });
    const [row] = await c.routesOf(entries[0]!.id);
    expect(row).toMatchObject({ ruta_id: id, nombre: "Subida", actividad: "caminar" });
    const datos = JSON.parse(row!.datos!);
    expect(datos.cambios).toEqual([
      { campo: "nombre", antes: "Senda", despues: "Subida" },
      { campo: "actividad", antes: "correr", despues: "caminar" },
      { campo: "etiquetas", antes: ["Monte"], despues: ["Pirineos"] },
      { campo: "notas" },
    ]);
    const all = JSON.stringify({ registro: entries, rows: await c.routesOf(entries[0]!.id) });
    expect(all).not.toContain("nota inicial secreta");
    expect(all).not.toContain("nota nueva secreta");
  });

  it("Guardar sin cambios: no se crea ninguna entrada", async () => {
    const id = await c.route({ nombre: "Senda", actividad: "caminar", etiquetas: ["Monte"] });
    await c.edit(id, { notas: "Sombra" }).expect(200);
    await clearRegistry();

    await c
      .edit(id, { nombre: "Senda", actividad: "caminar", etiquetas: ["Monte"], notas: "Sombra" })
      .expect(200);

    expect(await c.entries()).toEqual([]);
  });

  it("Papelera y restauración: una entrada por cada una de las cuatro operaciones", async () => {
    const id = await c.route({ nombre: "Senda" });
    await clearRegistry();

    await c.trash([id]).expect(204);
    await c.restore([id]).expect(204);
    await c.trash([id]).expect(204);
    await c.call("delete", "/papelera").expect(200);

    const entries = await c.entries();
    expect(entries.map((entry) => entry.suceso)).toEqual([
      "papelera",
      "restaurada",
      "papelera",
      "papelera_vaciada",
    ]);
    for (const entry of entries) {
      expect(entry.tipo).toBe("ruta");
      const rows = await c.routesOf(entry.id);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ inicio: expect.any(Date), actividad: "correr" });
      if (entry.suceso === "eliminada" || entry.suceso === "papelera_vaciada") {
        expect(rows[0]!.ruta_id).toBeNull();
      }
    }
  });

  it("Edición rechazada: no se crea ninguna entrada", async () => {
    const id = await c.route({ nombre: "Senda" });
    await clearRegistry();

    await c.edit(id, { nombre: "a".repeat(201) }).expect(400);
    await c.edit(999_999, { nombre: "Otra" }).expect(404);

    expect(await c.entries()).toEqual([]);
  });

  it("Operación en lote: 40 rutas a la papelera son una sola entrada con 40 rutas", async () => {
    const file = gpxFile(
      Array.from({ length: 40 }, (_, i) => ({ segments: [line(61, 2, 1, i * 7200)] })),
    );
    const imported = await c.results(file);
    const ids = imported.map((result) => result.ruta!.id);
    expect(ids).toHaveLength(40);
    await clearRegistry();

    await c.trash(ids).expect(204);

    const entries = await c.entries();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ tipo: "ruta", suceso: "papelera" });
    const res = await c.apiEntryRoutes(entries[0]!.id);
    expect(res.body.rutas).toHaveLength(40);
    expect(res.body.rutas.map((r: { id: number }) => r.id).sort()).toEqual([...ids].sort());
  });
});

describe("Registro de las etiquetas", () => {
  it("Etiquetar varias rutas: una entrada con la etiqueta y solo las dos rutas que cambian", async () => {
    const already = await c.route({ etiquetas: ["Pirineos"] });
    const one = await c.route();
    const two = await c.route();
    await clearRegistry();

    await c.batch({ rutas: [already, one, two], anadir: ["Pirineos"] }).expect(204);

    const entries = await c.entries();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ tipo: "etiqueta", suceso: "lote", error: 0 });
    expect(JSON.parse(entries[0]!.datos!)).toEqual({ anadidas: ["Pirineos"], quitadas: [] });
    const rows = await c.routesOf(entries[0]!.id);
    expect(rows.map((row) => row.ruta_id).sort()).toEqual([one, two].sort());
    for (const row of rows) {
      expect(JSON.parse(row.datos!).cambios).toEqual([
        { campo: "etiquetas", antes: [], despues: ["Pirineos"] },
      ]);
    }
  });

  it("Quitar etiquetas en lote: anota la etiqueta quitada", async () => {
    const id = await c.route({ etiquetas: ["Monte"] });
    const tag = await c.tagId("Monte");
    await clearRegistry();

    await c.batch({ rutas: [id], quitar: [tag] }).expect(204);

    const [entry] = await c.entries();
    expect(JSON.parse(entry!.datos!)).toEqual({ anadidas: [], quitadas: ["Monte"] });
  });

  it("Renombrar, unir y eliminar: tres entradas que conservan los nombres después de eliminarla", async () => {
    await c.route({ etiquetas: ["Monte"] });
    await c.route({ etiquetas: ["Pirineo"] });
    await c.route({ etiquetas: ["Pirineos"] });
    await clearRegistry();

    await c.call("patch", `/etiquetas/${await c.tagId("Monte")}`).send({ nombre: "Sierra" }).expect(200);
    await c
      .call("patch", `/etiquetas/${await c.tagId("Pirineo")}`)
      .send({ nombre: "Pirineos", unir: true })
      .expect(200);
    await c.call("delete", `/etiquetas/${await c.tagId("Sierra")}`).expect(204);

    const entries = await c.entries();
    expect(entries.map((entry) => entry.suceso)).toEqual(["renombrada", "unida", "eliminada"]);
    expect(entries.map((entry) => JSON.parse(entry.datos!))).toEqual([
      { antes: "Monte", despues: "Sierra", rutas: 1 },
      { antes: "Pirineo", despues: "Pirineos", rutas: 1 },
      { antes: "Sierra", rutas: 1 },
    ]);
    const names = entries.map((entry) => entry.datos).join(" ");
    expect(names).toContain("Sierra");
    expect(names).toContain("Pirineo");
    expect(names).toContain("Pirineos");
  });
});

describe("Rutas eliminadas definitivamente en el registro", () => {
  it("Entradas anteriores: desaparecen nombre, etiquetas y archivo y quedan fecha y actividad", async () => {
    const file = gpxFile([{ name: "Nombre secreto", type: "running", segments: [line()] }]);
    const [result] = await c.results(file, { fileName: "ruta-secreta.gpx" });
    const id = result!.ruta!.id;
    await c
      .edit(id, { nombre: "Nombre secreto", etiquetas: ["Etiqueta secreta"] })
      .expect(200);
    await c.trash([id]).expect(204);
    await c.call("delete", `/papelera/${id}`).expect(204);

    const entries = await c.entries();
    expect(entries.length).toBeGreaterThanOrEqual(4);
    const rows = await c.t.db.selectFrom("registro_rutas").selectAll().execute();
    expect(rows.length).toBeGreaterThan(0);
    const dump = JSON.stringify({ entries, rows });
    for (const secret of ["Nombre secreto", "Etiqueta secreta", "ruta-secreta.gpx"]) {
      expect(dump).not.toContain(secret);
    }
    for (const row of rows) {
      expect(row.ruta_id).toBeNull();
      expect(row.inicio).toEqual(expect.any(Date));
      expect(row.actividad).toBe("correr");
      expect(row.nombre).toBeNull();
      expect(row.datos).toBeNull();
    }
    expect(entries.find((entry) => entry.tipo === "importacion")!.archivo).toBeNull();
    expect(entries.some((entry) => entry.suceso === "editada")).toBe(true);
  });

  it("Entrada con más rutas: las otras dos conservan sus datos y el archivo compartido se pierde", async () => {
    const file = gpxFile([
      { name: "Primera", type: "running", segments: [line(61, 2, 1, 0)] },
      { name: "Segunda", type: "running", segments: [line(61, 2, 1, 3600)] },
      { name: "Tercera", type: "running", segments: [line(61, 2, 1, 7200)] },
    ]);
    const results = await c.results(file, { fileName: "compartido.gpx" });
    const ids = results.map((result) => result.ruta!.id);
    const [entry] = (await c.entries()).filter((row) => row.tipo === "importacion");
    expect(entry!.archivo).toBe("compartido.gpx");
    await c.trash([ids[0]!]).expect(204);

    await c.call("delete", `/papelera/${ids[0]}`).expect(204);

    const updated = (await c.t.db.selectFrom("registro").selectAll().where("id", "=", entry!.id).executeTakeFirstOrThrow());
    expect(updated.archivo).toBeNull();
    const rows = await c.routesOf(entry!.id);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ ruta_id: null, nombre: null, datos: null });
    expect(rows[1]).toMatchObject({ ruta_id: ids[1], nombre: "Segunda" });
    expect(JSON.parse(rows[1]!.datos!)).toMatchObject({ motivo: null });
    expect(rows[2]).toMatchObject({ ruta_id: ids[2], nombre: "Tercera" });
    expect(JSON.parse(rows[2]!.datos!)).toMatchObject({ motivo: null });
  });

  it("Ruta en la papelera en el registro: conserva todos sus datos", async () => {
    const [result] = await c.results(
      gpxFile([{ name: "Senda", type: "running", segments: [line()] }]),
      { fileName: "senda.gpx" },
    );
    const id = result!.ruta!.id;
    await c.edit(id, { etiquetas: ["Monte"] }).expect(200);
    await c.trash([id]).expect(204);

    const entries = await c.entries();
    const importEntry = entries.find((entry) => entry.tipo === "importacion")!;
    expect(importEntry.archivo).toBe("senda.gpx");
    const importRow = (await c.routesOf(importEntry.id))[0]!;
    expect(importRow).toMatchObject({ ruta_id: id, nombre: "Senda" });
    const editEntry = entries.find((entry) => entry.suceso === "editada")!;
    const editRow = (await c.routesOf(editEntry.id))[0]!;
    expect(JSON.parse(editRow.datos!).cambios).toEqual([
      { campo: "etiquetas", antes: [], despues: ["Monte"] },
    ]);
    const list = await c.list();
    const seen = list.body.entradas.find((entry: { id: number }) => entry.id === importEntry.id);
    expect(seen.ruta).toMatchObject({ id, visible: false, nombre: "Senda" });
  });
});

describe("Purga automática en el registro", () => {
  it("Purga de varias rutas: una entrada por cuenta y pasada, con sus rutas", async () => {
    const anaRoutes = [await c.route(), await c.route(), await c.route()];
    const bertaRoute = await c.route({}, { cookie: c.cookies.berta });
    await c.trash(anaRoutes).expect(204);
    await c.trash([bertaRoute], c.cookies.berta).expect(204);
    await c.advance(TRASH_MS);
    await c.t.drain();

    const result = await purgeExpired(c.t.db, c.t.now);

    expect(result).toMatchObject({ purged: 4, failed: 0 });
    const anaEntries = (await c.entries(c.ids.ana)).filter((entry) => entry.suceso === "caducada");
    const bertaEntries = (await c.entries(c.ids.berta)).filter((entry) => entry.suceso === "caducada");
    expect(anaEntries).toHaveLength(1);
    expect(bertaEntries).toHaveLength(1);
    expect(anaEntries[0]).toMatchObject({ tipo: "ruta", origen: "sistema", error: 0 });
    expect(await c.routesOf(anaEntries[0]!.id)).toHaveLength(3);
    expect(await c.routesOf(bertaEntries[0]!.id)).toHaveLength(1);
    for (const row of await c.routesOf(anaEntries[0]!.id)) {
      expect(row).toMatchObject({ ruta_id: null, actividad: "correr" });
      expect(row.inicio).toEqual(expect.any(Date));
    }
  });

  it("Purga al importar: la rutas caducadas tienen su propia entrada con origen sistema", async () => {
    const old = await c.route();
    await c.trash([old]).expect(204);
    await c.advance(TRASH_MS);
    await c.t.drain();
    await clearRegistry();

    await c.results(gpxFile([{ segments: [line(61, 2, 1, 3600)] }])).catch(() => []);

    const entries = await c.entries();
    const expired = entries.filter((entry) => entry.suceso === "caducada");
    expect(expired).toHaveLength(1);
    expect(expired[0]).toMatchObject({ tipo: "ruta", origen: "sistema" });
    const row = (await c.routesOf(expired[0]!.id))[0]!;
    expect(row).toMatchObject({ ruta_id: null, actividad: "correr" });
    expect(entries.some((entry) => entry.tipo === "importacion")).toBe(true);
  });

  it("Registro vaciado durante la pasada: si la entrada ya no existe, crea otra", async () => {
    const first = await c.route();
    const second = await c.route();
    await c.trash([first, second]).expect(204);
    await c.advance(TRASH_MS);
    await c.t.drain();
    const ids = [first, second].sort((a, b) => a - b);
    await sql`CREATE TRIGGER vaciar_mitad BEFORE DELETE ON rutas FOR EACH ROW
      BEGIN IF OLD.id = ${sql.raw(String(ids[1]))} THEN
        DELETE FROM registro WHERE suceso = 'caducada';
      END IF; END`.execute(c.t.db);
    try {
      await purgeExpired(c.t.db, c.t.now);
    } finally {
      await sql`DROP TRIGGER vaciar_mitad`.execute(c.t.db);
    }

    const caducadas = (await c.entries()).filter((entry) => entry.suceso === "caducada");
    expect(caducadas).toHaveLength(1);
    expect(await c.routesOf(caducadas[0]!.id)).toHaveLength(1);
    expect(await c.routes()).toEqual([]);
  });
});

describe("Restaurar desde la importación", () => {
  it("Restaurar con un archivo: crea una sola entrada, la de la importación", async () => {
    const file = gpxFile([{ type: "running", segments: [line()] }]);
    const [first] = await c.results(file);
    const id = first!.ruta!.id;
    await c.trash([id]).expect(204);
    await clearRegistry();

    const res = await c.upload(file, { restore: id });
    expect(res.status).toBe(200);
    expect(res.body.resultados[0].estado).toBe("restaurada");

    const entries = await c.entries();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ tipo: "importacion", suceso: "restaurar" });
    const [row] = await c.routesOf(entries[0]!.id);
    expect(row).toMatchObject({ ruta_id: id, resultado: "restaurada" });
  });
});
