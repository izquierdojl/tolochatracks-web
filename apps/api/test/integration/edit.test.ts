import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { pack, saveFile } from "../../src/imports/files.ts";
import { jsonFile, line, type FakePoint } from "../fixtures/tracks.ts";
import { type OrganizeContext, organizeContext } from "./organize.helpers.ts";

let c: OrganizeContext;

beforeAll(async () => {
  c = await organizeContext();
});
afterAll(() => c.t.close());
beforeEach(() => c.reset());

/** Un tramo a 5,4 km/h y otro a 20 km/h, que caminando no es plausible. */
const mixed = (from = 0): FakePoint[] => {
  const points: FakePoint[] = [];
  let north = 0;
  for (let i = 0; i <= 600; i++) {
    north += i === 0 ? 0 : i <= 300 ? 1.5 : 20 / 3.6;
    points.push({ at: from + i, north, alt: 500 + i / 10 });
  }
  return points;
};

/** Todo lo que sale de los puntos y la actividad. */
async function figures(id: number) {
  const row = (await c.row(id))!;
  const own = [
    "id",
    "cuenta_id",
    "original_id",
    "trazado_id",
    "importada_en",
    "app_id",
    "actividad_corregida",
  ];
  return Object.fromEntries(Object.entries(row).filter(([column]) => !own.includes(column)));
}

describe("Editar los datos de una ruta", () => {
  it("Cambiar un solo campo: se conservan las notas, las etiquetas y la actividad", async () => {
    const id = await c.route();
    await c.edit(id, { notas: "Con sombra", etiquetas: ["Monte"] }).expect(200);

    const res = await c.edit(id, { nombre: "Senda" }).expect(200);

    expect(res.body).toEqual({
      id,
      nombre: "Senda",
      notas: "Con sombra",
      actividad: "correr",
      etiquetas: [{ id: await c.tagId("Monte"), nombre: "Monte" }],
      accesorios: [],
    });
  });

  it("Vaciar nombre y notas: la ruta queda sin nombre propio y sin notas", async () => {
    const id = await c.route();
    await c.edit(id, { nombre: "Senda", notas: "Con sombra" }).expect(200);

    await c.edit(id, { nombre: "   ", notas: "" }).expect(200);

    expect(await c.row(id)).toMatchObject({ nombre: null, notas: null });
  });

  it("Notas con varias líneas: acentos, emojis y HTML se leen igual", async () => {
    const id = await c.route();
    const notas = "Peñarroya\nAragón 🌲⛰️\n\t<b>no es HTML</b> & \"más\"";

    await c.edit(id, { notas: ` ${notas.replaceAll("\n", "\r\n")}\u0000 ` }).expect(200);

    expect((await c.statistics(id)).body.ruta.notas).toBe(notas);
  });

  it("Datos demasiado largos: 400 con el campo afectado y sin cambios", async () => {
    const id = await c.route();
    const before = await c.row(id);

    for (const [field, value] of [
      ["nombre", "a".repeat(201)],
      ["notas", "🌲".repeat(5001)],
    ] as const) {
      const res = await c.edit(id, { [field]: value }).expect(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
      expect(res.body.error.details[0].field).toBe(field);
    }
    expect(await c.row(id)).toEqual(before);
    // En el límite sí caben, contados como caracteres y no como unidades UTF-16.
    await c.edit(id, { nombre: "🌲".repeat(200), notas: "🌲".repeat(5000) }).expect(200);
  });

  it.each([{}, { inicio: "2020-01-01T00:00:00Z" }, { nombre: "a", inicio: "x" }, { nombre: null }])(
    "Petición sin cambios o con campos desconocidos: %j responde 400",
    async (body) => {
      const id = await c.route();
      const before = await c.row(id);

      const res = await c.edit(id, body).expect(400);

      expect(res.body.error.code).toBe("VALIDATION_ERROR");
      expect(await c.row(id)).toEqual(before);
    },
  );

  it("Cambios a la vez: se conservan el nombre de una pestaña y las notas de otra", async () => {
    const id = await c.route();

    await Promise.all([
      c.edit(id, { nombre: "Senda" }).expect(200),
      c.edit(id, { notas: "Con sombra" }).expect(200),
    ]);

    expect(await c.row(id)).toMatchObject({ nombre: "Senda", notas: "Con sombra" });
  });
});

describe("Corregir la actividad", () => {
  const imported = (actividad: string, cookie = c.cookies.ana) =>
    c.route({ actividad }, { cookie, points: mixed() });

  it("Cifras recalculadas: las mismas que al importar con esa actividad", async () => {
    const id = await imported("caminar");
    const reference = await imported("bicicleta", c.cookies.berta);
    const before = await figures(id);

    const res = await c.edit(id, { actividad: "bicicleta" }).expect(200);

    expect(res.body.actividad).toBe("bicicleta");
    expect(await figures(id)).toEqual(await figures(reference));
    expect((await figures(id)).distancia).toBeGreaterThan(before.distancia as number);
    expect((await c.row(id))!.actividad_corregida).toBeTruthy();
    const detail = (await c.statistics(id)).body;
    const other = (await c.statistics(reference, {}, c.cookies.berta)).body;
    for (const part of ["resumen", "parciales", "porMinuto", "series"]) {
      expect(detail[part]).toEqual(other[part]);
    }
    expect((await c.get("/rutas")).body.totales.distanciaMetros).toBe(
      detail.resumen.distanciaMetros,
    );
  });

  it("Ida y vuelta: las cifras son las del principio", async () => {
    const id = await imported("caminar");
    const before = await figures(id);

    await c.edit(id, { actividad: "bicicleta" }).expect(200);
    await c.edit(id, { actividad: "caminar" }).expect(200);

    expect(await figures(id)).toEqual(before);
  });

  it("Misma actividad: no cambian las cifras ni se da por corregida", async () => {
    const id = await imported("caminar");
    const before = await c.row(id);

    await c.edit(id, { actividad: "caminar" }).expect(200);

    expect(await c.row(id)).toEqual(before);
  });

  it("Reemplazo durante el cambio: cifras de los puntos y la actividad que quedan", async () => {
    const id = await imported("caminar");
    const newer = mixed(7200).slice(0, 450);
    const other = await c.route({ actividad: "caminar" }, { points: newer });
    const reference = await c.route(
      { actividad: "bicicleta" },
      { points: newer, cookie: c.cookies.berta },
    );
    let pending: Promise<unknown> | undefined;

    // Con la cuenta bloqueada, la edición calcula y espera; entretanto cambian los puntos.
    await c.t.db.transaction().execute(async (trx) => {
      await trx.selectFrom("cuentas").select("id").where("id", "=", c.ids.ana).forUpdate().execute();
      pending = c.edit(id, { actividad: "bicicleta" }).then((res) => res.status);
      await expect
        .poll(async () => {
          const { rows } = await sql<{ n: number }>`SELECT COUNT(*) AS n
            FROM information_schema.innodb_trx WHERE trx_state = 'LOCK WAIT'`.execute(c.t.db);
          return Number(rows[0]!.n);
        // MariaDB no renueva esa vista si se consulta antes de 100 ms.
        }, { interval: 200, timeout: 5000 })
        .toBeGreaterThan(0);
      const source = (await c.row(other))!;
      const trace = await trx
        .selectFrom("archivos_partes")
        .select("datos")
        .where("archivo_id", "=", source.trazado_id)
        .executeTakeFirstOrThrow();
      const trazado_id = await saveFile(
        trx,
        c.ids.ana,
        "trazado",
        { ...(await pack(Buffer.alloc(0))), data: trace.datos },
        new Date(),
      );
      await trx
        .updateTable("rutas")
        .set({
          trazado_id,
          inicio: source.inicio,
          fin: source.fin,
          tiempo_activo_ms: source.tiempo_activo_ms,
          tiempo_total_ms: source.tiempo_total_ms,
          puntos: source.puntos,
          primer_punto_en: source.primer_punto_en,
          ultimo_punto_en: source.ultimo_punto_en,
          primera_lat: source.primera_lat,
          ultima_lat: source.ultima_lat,
        })
        .where("id", "=", id)
        .execute();
    });

    expect(await pending).toBe(200);
    expect(await figures(id)).toEqual(await figures(reference));
  });
});

describe("Privacidad de la edición", () => {
  it("Editar una ruta ajena: 404 también como administrador, sin cambios", async () => {
    const id = await c.route();
    const before = await c.row(id);
    const missing = await c.edit(999_999, { nombre: "x" }).expect(404);

    for (const cookie of [c.cookies.berta, c.cookies.admin]) {
      for (const body of [{ nombre: "x" }, { actividad: "bicicleta" }, { etiquetas: ["x"] }]) {
        const res = await c.edit(id, body, cookie).expect(404);
        expect(res.body).toEqual(missing.body);
      }
    }
    expect(await c.row(id)).toEqual(before);
    expect(await c.tags(c.cookies.berta)).toEqual([]);
  });

  it("Registros de una edición: sin nombre, notas ni etiquetas si falla la base de datos", async () => {
    const id = await c.route();
    await sql`CREATE TRIGGER fallo BEFORE UPDATE ON rutas FOR EACH ROW
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'nombre-secreto notas-secretas etiqueta-secreta'`.execute(
      c.t.db,
    );
    try {
      const res = await c
        .edit(id, {
          nombre: "nombre-secreto",
          notas: "notas-secretas",
          etiquetas: ["etiqueta-secreta"],
        })
        .expect(500);

      expect(res.body.error.code).toBe("INTERNAL_ERROR");
      const log = c.t.lines.join("\n");
      expect(log).toContain("No se pudo guardar la ruta");
      expect(log).not.toMatch(/secret/);
      expect(await c.tags()).toEqual([]);
    } finally {
      await sql`DROP TRIGGER fallo`.execute(c.t.db);
    }
  });

  it("un archivo importado con datos personales tampoco los deja en los registros", async () => {
    await sql`CREATE TRIGGER fallo_etiquetas BEFORE INSERT ON etiquetas FOR EACH ROW
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'etiqueta-secreta'`.execute(c.t.db);
    try {
      await c
        .upload(jsonFile(line(), { notas: "notas-secretas", etiquetas: ["etiqueta-secreta"] }))
        .expect(500);

      expect(c.t.lines.join("\n")).not.toMatch(/secret/);
      expect(await c.routes()).toEqual([]);
    } finally {
      await sql`DROP TRIGGER fallo_etiquetas`.execute(c.t.db);
    }
  });
});
