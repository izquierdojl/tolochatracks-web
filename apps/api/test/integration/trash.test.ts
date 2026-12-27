import { sql } from "kysely";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createDatabase } from "../../src/db/database.ts";
import { migrations } from "../../src/db/migrations/index.ts";
import { createPurge, PURGE_INTERVAL_MS } from "../../src/purge.ts";
import { start } from "../../src/start.ts";
import { TRASH_MS } from "../../src/tracks/scope.ts";
import { purgeExpired } from "../../src/tracks/trash.ts";
import { gpxFile, jsonFile, line } from "../fixtures/tracks.ts";
import { memoryLogger } from "../helpers.ts";
import { DAY } from "./context.ts";
import { type OrganizeContext, organizeContext } from "./organize.helpers.ts";

let c: OrganizeContext;

beforeAll(async () => {
  c = await organizeContext();
});
afterAll(() => c.t.close());
beforeEach(() => c.reset());
afterEach(() => void vi.useRealTimers());

const trashList = (cookie?: string, cursor?: string) =>
  c.get("/papelera", cookie).query(cursor ? { cursor } : {});
const destroy = (id: number, cookie?: string) => c.call("delete", `/papelera/${id}`, cookie);
const empty = (cookie?: string) => c.call("delete", "/papelera", cookie);
const deleted = async (cookie?: string) => {
  const id = await c.route({}, cookie ? { cookie } : {});
  await c.trash([id], cookie).expect(204);
  return id;
};
const trashedIds = async (cookie?: string) =>
  ((await trashList(cookie).expect(200)).body.rutas as { id: number }[]).map((r) => r.id);

/** Dos rutas que comparten su original. */
async function shared() {
  const results = await c.results(
    gpxFile([
      { segments: [line()] },
      { segments: [line(61, 2, 1, 3600)] },
    ]),
  );
  return results.map((r) => r.ruta!.id) as [number, number];
}

/** Nada sin usar y nada que falte. */
async function filesMatchRoutes() {
  const used = new Set((await c.routes()).flatMap((r) => [r.original_id, r.trazado_id]));
  expect((await c.files()).map((f) => f.id).sort()).toEqual([...used].sort());
}

describe("Enviar a la papelera", () => {
  it("Enviar varias rutas: con su fecha de borrado y de caducidad, 30 días después", async () => {
    const ids = [await c.route(), await c.route(), await c.route()];
    const now = c.t.now();

    await c.trash(ids).expect(204);

    const res = await trashList().expect(200);
    expect(res.body.total).toBe(3);
    expect(res.body.rutas.map((r: { id: number }) => r.id).sort()).toEqual(ids);
    expect(res.body.rutas[0]).toMatchObject({
      origen: "json",
      actividad: "correr",
      etiquetas: [],
      eliminadaEn: now.toISOString(),
      caducaEn: new Date(now.getTime() + 30 * DAY).toISOString(),
    });
  });

  it("Ruta no disponible al borrar: 409 sin indicar cuál y sin cambios", async () => {
    const own = await c.route();
    const foreign = await c.route({}, { cookie: c.cookies.berta });
    const gone = await deleted();

    for (const other of [999_999, foreign, gone]) {
      const res = await c.trash([own, other]).expect(409);
      expect(res.body.error.code).toBe("ROUTES_UNAVAILABLE");
    }
    expect((await c.row(own))!.eliminada_en).toBeNull();
    expect((await c.row(foreign))!.eliminada_en).toBeNull();
    await c.trash(Array.from({ length: 101 }, (_, i) => i + 1)).expect(400);
  });
});

describe("Rutas en la papelera", () => {
  it("Fuera del historial: lista, totales y calendario solo cuentan la otra", async () => {
    const kept = await c.route();
    await deleted();

    const list = (await c.get("/rutas")).body;
    const month = (await c.get("/rutas/calendario").query({ mes: "2026-05" })).body;

    expect(list.rutas.map((r: { id: number }) => r.id)).toEqual([kept]);
    expect(list.totales.rutas).toBe(1);
    expect(month.totales).toEqual(list.totales);
    expect(month.dias).toMatchObject([{ rutas: 1 }]);
  });

  it("Operaciones sobre una ruta borrada: 404 en todas las de /rutas/:id y al reemplazar", async () => {
    const points = line();
    const file = jsonFile(points);
    const [{ ruta }] = (await c.results(file)) as unknown as [{ ruta: { id: number } }];
    await c.trash([ruta.id]).expect(204);
    const before = await c.row(ruta.id);
    // Todas las publicadas: una nueva queda cubierta sin tocar este test.
    const operations = (c.t.app.locals.routes as { method: string; path: string }[]).filter((r) =>
      r.path.startsWith("/rutas/:id"),
    );
    expect(operations.length).toBeGreaterThanOrEqual(6);

    for (const { method, path } of operations) {
      const call = c.call(method as "get", path.replace(":id", String(ruta.id)));
      const res = await (method === "get" ? call : call.send({ nombre: "x" }));
      expect(res.status, `${method} ${path}`).toBe(404);
      expect(res.body.error.code).toBe("NOT_FOUND");
    }
    const replaced = await c.upload(file, { replace: ruta.id }).expect(404);
    expect(replaced.body.error.code).toBe("NOT_FOUND");
    expect(await c.row(ruta.id)).toEqual(before);
  });
});

describe("Consultar la papelera", () => {
  it("Páginas de la papelera: 25 y 5 sin repetir ni omitir, con un total de 30", async () => {
    const ids: number[] = [];
    for (let i = 0; i < 30; i++) ids.push(await c.route());
    await c.trash(ids).expect(204);

    const first = (await trashList().expect(200)).body;
    const second = (await trashList(undefined, first.siguiente).expect(200)).body;

    expect([first.rutas.length, second.rutas.length]).toEqual([25, 5]);
    expect([first.total, second.total]).toEqual([30, 30]);
    expect(second.siguiente).toBeNull();
    const all = [...first.rutas, ...second.rutas].map((r: { id: number }) => r.id);
    expect(all).toEqual([...ids].reverse());
    await trashList(undefined, "no-es").expect(400);
  });

  it("Papelera vacía: lista vacía con un total de 0", async () => {
    await c.route();

    expect((await trashList().expect(200)).body).toEqual({ rutas: [], siguiente: null, total: 0 });
  });
});

describe("Restaurar", () => {
  it("Restaurar con sus datos: vuelve con todos y las mismas cifras", async () => {
    const id = await c.route();
    await c
      .edit(id, { nombre: "Senda", notas: "Sombra", etiquetas: ["Monte"], actividad: "bicicleta" })
      .expect(200);
    const row = await c.row(id);
    const list = (await c.get("/rutas")).body;
    await c.trash([id]).expect(204);

    await c.restore([id]).expect(204);

    expect(await c.row(id)).toEqual(row);
    expect((await c.get("/rutas")).body).toEqual(list);
    expect((await c.get("/rutas/calendario")).body.totales.rutas).toBe(1);
  });

  it("Restaurar una no disponible: 409 y no se restaura ninguna", async () => {
    const gone = await deleted();
    const kept = await c.route();
    const foreign = await deleted(c.cookies.berta);

    for (const other of [999_999, kept, foreign]) {
      const res = await c.restore([gone, other]).expect(409);
      expect(res.body.error.code).toBe("ROUTES_UNAVAILABLE");
    }
    expect(await trashedIds()).toEqual([gone]);
  });

  it("Borrar de nuevo: la caducidad se cuenta desde el último borrado", async () => {
    const id = await deleted();
    await c.restore([id]).expect(204);
    await c.advance(10 * DAY);

    await c.trash([id]).expect(204);

    const [route] = (await trashList()).body.rutas;
    expect(route.caducaEn).toBe(new Date(c.t.now().getTime() + 30 * DAY).toISOString());
  });
});

describe("Borrado definitivo", () => {
  it("Eliminar una definitivamente: desaparecen la ruta, sus puntos y su original", async () => {
    const id = await deleted();

    await destroy(id).expect(204);

    expect(await c.routes()).toEqual([]);
    expect(await c.files()).toEqual([]);
    await c.restore([id]).expect(409);
    await destroy(id).expect(404);
  });

  it.each(["en el historial", "en la papelera"])(
    "Original compartido con otra ruta %s: se conserva",
    async (where) => {
      const [first, second] = await shared();
      await c.trash(where === "en la papelera" ? [first, second] : [first]).expect(204);

      await destroy(first).expect(204);

      await filesMatchRoutes();
      if (where === "en la papelera") await c.restore([second]).expect(204);
      await c.get(`/rutas/${second}/original`).expect(200);
      await c.get(`/rutas/${second}/trazado`).expect(200);
    },
  );

  it("Vaciar la papelera: desaparecen todas las suyas y ninguna del historial", async () => {
    const [first, second] = await shared();
    await c.trash([first]).expect(204);
    await deleted();
    const foreign = await deleted(c.cookies.berta);
    const before = await c.row(second);

    const res = await empty().expect(200);

    expect(res.body).toEqual({ rutas: 2 });
    expect((await c.routes()).map((r) => r.id).sort()).toEqual([second, foreign].sort());
    expect(await c.row(second)).toEqual(before);
    await filesMatchRoutes();
    expect((await empty().expect(200)).body).toEqual({ rutas: 0 });
  });

  it("Ruta que no está en la papelera: 404 y la ruta no cambia", async () => {
    const id = await c.route();
    const before = await c.row(id);

    const res = await destroy(id).expect(404);

    expect(res.body.error.code).toBe("NOT_FOUND");
    expect(await c.row(id)).toEqual(before);
  });

  it("Importar tras el borrado definitivo: se importa como nueva, sin sus datos", async () => {
    const file = jsonFile();
    const [{ ruta }] = (await c.results(file)) as unknown as [{ ruta: { id: number } }];
    await c.edit(ruta.id, { nombre: "Senda", etiquetas: ["Monte"] }).expect(200);
    await c.trash([ruta.id]).expect(204);
    await destroy(ruta.id).expect(204);

    const [result] = await c.results(file);

    expect(result!.estado).toBe("importada");
    expect(await c.row(result!.ruta!.id)).toMatchObject({ nombre: null });
    expect(await c.tagsOf(result!.ruta!.id)).toEqual([]);
  });
});

describe("Caducidad", () => {
  const purge = () => {
    const { logger, lines } = memoryLogger();
    return { task: createPurge({ db: c.t.db, now: c.t.now, logger }), lines };
  };

  it("Antes y después del plazo: a los 30 días deja de poder restaurarse", async () => {
    const id = await deleted();
    await c.advance(TRASH_MS - 1000);
    expect(await trashedIds()).toEqual([id]);
    await c.restore([id]).expect(204);
    await c.trash([id]).expect(204);

    await c.advance(TRASH_MS);

    expect(await trashedIds()).toEqual([]);
    await c.restore([id]).expect(409);
    await destroy(id).expect(404);
    expect((await empty()).body).toEqual({ rutas: 0 });
    // Sin purgar todavía.
    expect(await c.row(id)).toBeDefined();
  });

  it("Purga: al empezar y cada hora, en cuentas activas y desactivadas", async () => {
    const inactive = await c.t.seed({ email: "dora@example.org" });
    const cookie = await c.t.signIn("dora@example.org");
    await deleted(cookie);
    await c.t.db.updateTable("cuentas").set({ activa: false }).where("id", "=", inactive).execute();
    const [first, second] = await shared();
    await c.trash([first]).expect(204);
    await c.advance(29 * DAY);
    const recent = await deleted();
    const later = await deleted();
    await c.advance(DAY);
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    const { task, lines } = purge();
    const ids = async () => (await c.routes()).map((r) => r.id).sort();

    task.start();

    await expect.poll(ids).toEqual([second, recent, later].sort());
    await filesMatchRoutes();
    await expect.poll(() => lines).toEqual(["Papelera: 2 rutas caducadas eliminadas"]);

    c.t.advance(29 * DAY);
    await vi.advanceTimersByTimeAsync(PURGE_INTERVAL_MS);
    await expect.poll(ids).toEqual([second]);
    expect(PURGE_INTERVAL_MS).toBe(60 * 60 * 1000);
    await filesMatchRoutes();
    await task.stop();
    vi.useRealTimers();
    // Las sesiones han caducado con el salto del reloj.
    await c.advance(0);
  });

  it("Purga: la aplicación la lanza al arrancar", async () => {
    const id = await deleted();
    await c.t.db
      .updateTable("rutas")
      .set({ eliminada_en: new Date("2000-01-01T00:00:00Z") })
      .where("id", "=", id)
      .execute();
    const { logger } = memoryLogger();

    const running = await start({ ...c.t.temp.config, host: "127.0.0.1" }, migrations, logger);

    try {
      await expect.poll(() => c.row(id)).toBeUndefined();
    } finally {
      await running.stop();
    }
  });

  it("Fallo de la purga: se registra sin datos y se repite en la siguiente", async () => {
    const id = await deleted();
    await c.advance(TRASH_MS);
    await sql`CREATE TRIGGER fallo BEFORE DELETE ON rutas FOR EACH ROW
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'nombre-secreto'`.execute(c.t.db);
    const { task, lines } = purge();
    try {
      await task.run();

      expect(lines).toHaveLength(1);
      expect(lines[0]).toContain("Fallo de la purga");
      expect(lines[0]).not.toContain("secreto");
      await c.get("/rutas").expect(200);
    } finally {
      await sql`DROP TRIGGER fallo`.execute(c.t.db);
    }

    await task.run();

    expect(await c.row(id)).toBeUndefined();
    await filesMatchRoutes();
  });

  it("Fallo de la purga: una ruta que falla no detiene las demás", async () => {
    const ids = [await deleted(), await deleted(), await deleted()];
    await c.advance(TRASH_MS);
    await sql`CREATE TRIGGER fallo BEFORE DELETE ON rutas FOR EACH ROW
      BEGIN IF OLD.id = ${sql.raw(String(ids[0]))} THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'nombre-secreto';
      END IF; END`.execute(c.t.db);
    const { task, lines } = purge();
    try {
      await task.run();

      expect(await c.row(ids[0]!)).toBeDefined();
      expect(await c.row(ids[1]!)).toBeUndefined();
      expect(await c.row(ids[2]!)).toBeUndefined();
      expect(lines.join("\n")).toContain("No se pudo purgar 1 rutas");
      expect(lines.join("\n")).not.toContain("secreto");
      await filesMatchRoutes();
    } finally {
      await sql`DROP TRIGGER fallo`.execute(c.t.db);
    }
  });

  it("Parada durante la purga: termina la ruta en curso y no deja ninguna a medias", async () => {
    for (let i = 0; i < 5; i++) await deleted();
    await c.advance(TRASH_MS);
    const db = createDatabase(c.t.temp.config.db);
    let checks = 0;

    // Se pide parar después de la primera.
    expect(await purgeExpired(db, c.t.now, () => checks++ > 0)).toMatchObject({ purged: 1 });
    expect(await c.routes()).toHaveLength(4);
    await filesMatchRoutes();

    const { logger, lines } = memoryLogger();
    const task = createPurge({ db, now: c.t.now, logger });
    task.start();
    await task.stop();
    await db.destroy();

    expect(lines.join()).not.toContain("Fallo");
    await filesMatchRoutes();
  });
});

describe("Privacidad de la papelera", () => {
  it("Papelera ajena: nadie ve ni cambia las rutas de otra cuenta", async () => {
    const id = await deleted();
    const before = await c.row(id);

    for (const cookie of [c.cookies.berta, c.cookies.admin]) {
      expect((await trashList(cookie)).body).toEqual({ rutas: [], siguiente: null, total: 0 });
      expect((await empty(cookie).expect(200)).body).toEqual({ rutas: 0 });
      expect((await c.restore([id], cookie).expect(409)).body).toEqual(
        (await c.restore([999_999], cookie)).body,
      );
      expect((await destroy(id, cookie).expect(404)).body).toEqual(
        (await destroy(999_999, cookie)).body,
      );
      expect((await c.trash([id], cookie)).status).toBe(409);
    }
    expect(await c.row(id)).toEqual(before);
  });
});
