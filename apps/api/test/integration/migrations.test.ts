import { readFileSync } from "node:fs";
import { sql } from "kysely";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDatabase, type Database } from "../../src/db/database.ts";
import { migrations as realMigrations } from "../../src/db/migrations/index.ts";
import { migrateToLatest, type Migrations, revertLast } from "../../src/db/migrator.ts";
import { revertCommand } from "../../src/revert-command.ts";
import { type Running, start } from "../../src/start.ts";
import { memoryLogger } from "../helpers.ts";
import { server, type TemporaryDatabase, temporaryDatabase } from "./helpers.ts";
import { testMigrations } from "./migrations.fixtures.ts";

/** Las reales, que `start` necesita, seguidas de las propias de estos tests. */
const allMigrations: Migrations = { ...realMigrations, ...testMigrations };
const names = Object.keys(allMigrations);

let temp: TemporaryDatabase;
let db: Database;
let running: Running[] = [];

beforeEach(async () => {
  temp = await temporaryDatabase();
  db = createDatabase(temp.config.db);
});

afterEach(async () => {
  await Promise.all(running.map((r) => r.stop()));
  running = [];
  await db.destroy();
  await temp.drop();
});

async function boot(migrations: Migrations, logger = memoryLogger().logger) {
  const instance = await start(temp.config, migrations, logger);
  running.push(instance);
  return instance;
}

/** Descripción comparable del esquema, sin las tablas internas de Kysely. */
async function schema() {
  const { rows: columns } = await sql`
    SELECT table_name, column_name, column_type, is_nullable, column_default, extra
    FROM information_schema.columns
    WHERE table_schema = ${temp.name} AND table_name NOT LIKE 'kysely%'
    ORDER BY table_name, ordinal_position`.execute(db);
  const { rows: indexes } = await sql`
    SELECT table_name, index_name, column_name, non_unique
    FROM information_schema.statistics
    WHERE table_schema = ${temp.name} AND table_name NOT LIKE 'kysely%'
    ORDER BY table_name, index_name, seq_in_index`.execute(db);
  return { columns, indexes };
}

const applied = async () =>
  (await sql<{ name: string }>`SELECT name FROM kysely_migration ORDER BY name`.execute(db)).rows
    .map((row) => row.name);

/** Cuenta cuántas veces se ejecuta cada `up`. */
function counting(migrations: Migrations) {
  const runs: string[] = [];
  const wrapped: Migrations = Object.fromEntries(
    Object.entries(migrations).map(([name, migration]) => [
      name,
      {
        ...migration,
        up: async (database) => {
          runs.push(name);
          await migration.up(database);
        },
      },
    ]),
  );
  return { wrapped, runs };
}

describe("Migraciones al arrancar", () => {
  it("Base de datos nueva: aplica todas en orden y después atiende peticiones", async () => {
    const { wrapped, runs } = counting(allMigrations);
    const { logger, lines } = memoryLogger();

    const { server: http } = await boot(wrapped, logger);

    expect(runs).toEqual(names);
    const listening = lines.findIndex((line) => line.includes("escuchando"));
    expect(lines.findIndex((line) => line.includes("9002_indice_instante"))).toBeLessThan(listening);
    expect((await request(http).get("/api/v1/health")).status).toBe(200);
  });

  it("Esquema al día: no modifica el esquema y atiende peticiones", async () => {
    await migrateToLatest(db, allMigrations, memoryLogger().logger);
    const before = await schema();
    const { wrapped, runs } = counting(allMigrations);

    const { server: http } = await boot(wrapped);

    expect(runs).toEqual([]);
    expect(await schema()).toEqual(before);
    expect((await request(http).get("/api/v1/health")).status).toBe(200);
  });

  it("Arranques simultáneos: cada migración se aplica una sola vez", async () => {
    const { wrapped, runs } = counting(allMigrations);

    await Promise.all([boot(wrapped), boot(wrapped)]);

    expect(runs.sort()).toEqual(names);
    expect(await applied()).toEqual(names);
  });

  it("Migración fallida: termina con error, la nombra y no atiende peticiones", async () => {
    const broken: Migrations = {
      ...allMigrations,
      "9003_rota": {
        up: async (database) => {
          await sql`ALTER TABLE no_existe ADD COLUMN x int`.execute(database);
        },
        down: async () => {},
      },
    };
    const { logger, lines } = memoryLogger();

    await expect(start(temp.config, broken, logger)).rejects.toThrow("«9003_rota»");
    expect(lines.join("\n")).not.toContain("escuchando");
  });

  it("Parada durante una migración: termina la que está en curso y no empieza otra", async () => {
    const abort = new AbortController();
    const [first] = names as [string];
    const { wrapped, runs } = counting({
      ...allMigrations,
      [first]: {
        ...allMigrations[first]!,
        up: async (database) => {
          abort.abort();
          await allMigrations[first]!.up(database);
        },
      },
    });
    const { logger, lines } = memoryLogger();

    await expect(start(temp.config, wrapped, logger, abort.signal)).rejects.toMatchObject({
      name: "AbortError",
    });

    expect(runs).toEqual([first]);
    expect(await applied()).toEqual([first]);
    expect(lines.join("\n")).not.toContain("escuchando");
    await boot(allMigrations);
    expect(await applied()).toEqual(names);
  });
});

describe("Migraciones reversibles", () => {
  const env = () => ({
    DB_HOST: server.host,
    DB_PORT: String(server.port),
    DB_NAME: temp.name,
    DB_USER: server.user,
    DB_PASSWORD: server.password,
  });

  it("Ida y vuelta: el esquema final es igual al de la primera vez", async () => {
    const { logger } = memoryLogger();
    await migrateToLatest(db, allMigrations, logger);
    const first = await schema();

    while (await revertLast(db, allMigrations));
    expect((await schema()).columns).toEqual([]);
    await migrateToLatest(db, allMigrations, logger);

    expect(await schema()).toEqual(first);
  });

  it("Reversión confirmada: revierte solo la última e informa de su nombre", async () => {
    await migrateToLatest(db, allMigrations, memoryLogger().logger);
    const { logger, lines } = memoryLogger();

    expect(await revertCommand(["--confirmar"], env(), allMigrations, logger)).toBe(0);

    expect(lines).toContain("Migración revertida: 9002_indice_instante");
    expect(await applied()).toEqual(names.slice(0, -1));
  });

  it("Reversión sin confirmar: no modifica nada y explica cómo confirmarlo", async () => {
    await migrateToLatest(db, allMigrations, memoryLogger().logger);
    const before = await schema();
    const { logger, lines } = memoryLogger();

    expect(await revertCommand([], env(), allMigrations, logger)).toBe(1);

    expect(lines.join()).toContain("--confirmar");
    expect(await schema()).toEqual(before);
    expect(await applied()).toEqual(names);
  });

  it("La guía de vuelta atrás coincide con las migraciones registradas", () => {
    const guide = readFileSync(
      new URL("../../../../docs/instalacion.md", import.meta.url),
      "utf8",
    );
    expect(Object.keys(realMigrations)).toHaveLength(20);
    const steps: [string, string][] = [
      ["accesorios** hay que ejecutar el comando de reversión", "cinco veces"],
      ["registro de actividad** hay que ejecutarlo", "siete veces"],
      ["configuración y las tarjetas** hay que ejecutarlo", "nueve veces"],
      ["panel de estadísticas** hay que ejecutarlo", "nueve veces"],
      ["edición y la papelera** hay que ejecutarlo", "catorce veces"],
      ["historial** hay que ejecutarlo", "quince veces"],
      ["importación de rutas** hay que ejecutarlo", "dieciocho veces"],
      ["la 0.1.0** hay que ejecutarlo", "veinte veces"],
    ];
    for (const [start, count] of steps) {
      const at = guide.indexOf(start);
      expect(at, start).toBeGreaterThanOrEqual(0);
      expect(guide.slice(at, at + start.length + count.length + 2), start).toContain(count);
    }
  });

  it("Nada que revertir: no modifica nada e informa de ello", async () => {
    const { logger, lines } = memoryLogger();

    expect(await revertCommand(["--confirmar"], env(), allMigrations, logger)).toBe(0);

    expect(lines).toContain("No hay migraciones que revertir.");
    expect((await schema()).columns).toEqual([]);
  });
});

const upTo = (included: (name: string) => boolean): Migrations =>
  Object.fromEntries(Object.entries(realMigrations).filter(([name]) => included(name)));

/** Una cuenta y una ruta ficticia, con solo las columnas de las primeras versiones. */
async function storeRoute() {
  await sql`INSERT INTO cuentas (correo, nombre, clave_hash, clave_temporal, rol, activa,
    zona_horaria, creada_en)
    VALUES ('ana@example.org', 'Ana', 'x', 0, 'persona', 1, 'UTC', NOW(3))`.execute(db);
  await sql`INSERT INTO archivos (cuenta_id, tipo, bytes, creado_en)
    VALUES (1, 'original', 1, NOW(3))`.execute(db);
  await sql`INSERT INTO rutas (cuenta_id, original_id, trazado_id, origen, actividad, inicio, fin,
    primer_punto_en, ultimo_punto_en, primera_lat, primera_lon, ultima_lat, ultima_lon, distancia,
    velocidad_media, velocidad_maxima, desnivel_positivo, desnivel_negativo, tiempo_activo_ms,
    tiempo_total_ms, puntos, puntos_validos, calculo_version, importada_en)
    VALUES (1, 1, 1, 'gpx', 'correr', NOW(3), NOW(3), NOW(3), NOW(3), 41, -0.3, 41, -0.3, 1234.5,
    2, 3, 4, 5, 6000, 7000, 8, 9, 1, NOW(3))`.execute(db);
}

describe("Migraciones de cuentas, sesiones y rutas", () => {
  it("Ida y vuelta: las migraciones reales dejan el mismo esquema", async () => {
    const { logger } = memoryLogger();
    await migrateToLatest(db, realMigrations, logger);
    const first = await schema();
    const tables = first.columns.map((column) => (column as { table_name: string }).table_name);
    expect(new Set(tables)).toEqual(
      new Set([
        "cuentas",
        "sesiones",
        "archivos",
        "archivos_partes",
        "rutas",
        "etiquetas",
        "rutas_etiquetas",
        "avatares",
        "registro",
        "registro_rutas",
        "tipos_accesorio",
        "accesorios",
        "accesorios_actividades",
        "accesorios_fotos",
        "rutas_accesorios",
      ]),
    );

    while (await revertLast(db, realMigrations));
    expect((await schema()).columns).toEqual([]);
    await migrateToLatest(db, realMigrations, logger);

    expect(await schema()).toEqual(first);
  });

  it("La miniatura se añade y se quita sin tocar las rutas ya guardadas", async () => {
    const { logger } = memoryLogger();
    const column = "0006_anadir_miniatura";
    await migrateToLatest(db, upTo((name) => name < column), logger);
    const withColumn = upTo((name) => name <= column);
    await storeRoute();
    const rows = async () => (await sql<object>`SELECT * FROM rutas`.execute(db)).rows;
    const stored = await rows();

    await migrateToLatest(db, withColumn, logger);
    expect(await rows()).toEqual(stored.map((row) => ({ ...row, miniatura: null })));
    expect(await revertLast(db, withColumn)).toBe(column);
    expect(await rows()).toEqual(stored);
    await migrateToLatest(db, withColumn, logger);
    expect(await rows()).toEqual(stored.map((row) => ({ ...row, miniatura: null })));
  });

  it("Las de edición y papelera se añaden y se quitan con rutas ya guardadas", async () => {
    const { logger } = memoryLogger();
    await migrateToLatest(db, upTo((name) => name < "0007"), logger);
    await storeRoute();
    const rows = async () => (await sql<object>`SELECT * FROM rutas`.execute(db)).rows;
    const stored = await rows();
    // Sin corregir y fuera de la papelera.
    const migrated = stored.map((row) => ({
      ...row,
      actividad_corregida: 0,
      notas: null,
      eliminada_en: null,
    }));

    // Hasta la última de la papelera y las etiquetas, haya las que haya después.
    const organized = upTo((name) => name <= "0011_crear_rutas_etiquetas");
    await migrateToLatest(db, organized, logger);
    expect(await rows()).toEqual(migrated);
    for (let i = 0; i < 5; i++) await revertLast(db, organized);
    expect(await rows()).toEqual(stored);
    await migrateToLatest(db, organized, logger);
    expect(await rows()).toEqual(migrated);
  });

  it("Vista de las cuentas existentes: al actualizar y en las nuevas es la lista", async () => {
    const { logger } = memoryLogger();
    const column = "0012_anadir_vista_rutas";
    await migrateToLatest(db, upTo((name) => name < column), logger);
    const withColumn = upTo((name) => name <= column);
    await storeRoute();
    const rows = async () => (await sql<object>`SELECT * FROM cuentas`.execute(db)).rows;
    const stored = await rows();
    const migrated = stored.map((row) => ({ ...row, vista_rutas: "lista" }));

    await migrateToLatest(db, withColumn, logger);
    expect(await rows()).toEqual(migrated);
    expect(await revertLast(db, withColumn)).toBe(column);
    expect(await rows()).toEqual(stored);
    await migrateToLatest(db, withColumn, logger);
    expect(await rows()).toEqual(migrated);

    await sql`INSERT INTO cuentas (correo, nombre, clave_hash, clave_temporal, rol, activa,
      zona_horaria, creada_en)
      VALUES ('berta@example.org', 'Berta', 'x', 0, 'persona', 1, 'UTC', NOW(3))`.execute(db);
    expect(await rows()).toMatchObject([{ vista_rutas: "lista" }, { vista_rutas: "lista" }]);
  });

  it("Los avatares se crean y se borran sin tocar las cuentas", async () => {
    const { logger } = memoryLogger();
    const avatars = upTo((name) => name <= "0013_crear_avatares");
    await migrateToLatest(db, avatars, logger);
    await storeRoute();
    const accounts = async () => (await sql<object>`SELECT * FROM cuentas`.execute(db)).rows;
    const stored = await accounts();
    const first = await schema();
    await sql`INSERT INTO avatares (cuenta_id, datos, guardado_en) VALUES (1, 'x', NOW(3))`.execute(
      db,
    );

    expect(await revertLast(db, avatars)).toBe("0013_crear_avatares");
    expect(await accounts()).toEqual(stored);
    await migrateToLatest(db, avatars, logger);
    expect(await schema()).toEqual(first);
  });

  it("Registro inicial: con rutas ya guardadas, al actualizar el registro queda vacío", async () => {
    const { logger } = memoryLogger();
    await migrateToLatest(db, upTo((name) => name < "0014"), logger);
    await storeRoute();
    const routes = (await sql<object>`SELECT * FROM rutas`.execute(db)).rows;

    await migrateToLatest(db, realMigrations, logger);

    expect((await sql`SELECT * FROM registro`.execute(db)).rows).toEqual([]);
    expect((await sql`SELECT * FROM registro_rutas`.execute(db)).rows).toEqual([]);
    expect((await sql<object>`SELECT * FROM rutas`.execute(db)).rows).toEqual(routes);
  });

  it("Los accesorios se crean y se quitan sin tocar las rutas guardadas, y borran en cascada", async () => {
    const { logger } = memoryLogger();
    const accessories = upTo((name) => name <= "0020_crear_rutas_accesorios");
    await migrateToLatest(db, accessories, logger);
    await storeRoute();
    const routes = async () => (await sql<object>`SELECT * FROM rutas`.execute(db)).rows;
    const stored = await routes();

    await sql`INSERT INTO tipos_accesorio (cuenta_id, nombre) VALUES (1, 'Zapatillas')`.execute(db);
    await sql`INSERT INTO accesorios (cuenta_id, tipo_id, modelo, precio_centimos, adquirido, creado_en)
      VALUES (1, 1, 'Ficticia', 12000, '2026-01-01', NOW(3))`.execute(db);
    await sql`INSERT INTO accesorios_actividades (accesorio_id, actividad) VALUES (1, 'correr')`.execute(db);
    await sql`INSERT INTO accesorios_fotos (accesorio_id, datos, guardada_en)
      VALUES (1, 'foto', NOW(3))`.execute(db);
    await sql`INSERT INTO rutas_accesorios (ruta_id, accesorio_id, automatico) VALUES (1, 1, 1)`.execute(db);
    const withAccessories = await schema();

    // Ida y vuelta de las cinco migraciones: se pierden los accesorios y las rutas siguen.
    for (let i = 0; i < 5; i++) await revertLast(db, accessories);
    expect(await routes()).toEqual(stored);
    await migrateToLatest(db, accessories, logger);
    expect(await schema()).toEqual(withAccessories);
    expect(await routes()).toEqual(stored);

    await sql`INSERT INTO tipos_accesorio (cuenta_id, nombre) VALUES (1, 'Zapatillas')`.execute(db);
    await sql`INSERT INTO accesorios (cuenta_id, tipo_id, modelo, precio_centimos, adquirido, creado_en)
      VALUES (1, 1, 'Ficticia', 12000, '2026-01-01', NOW(3))`.execute(db);
    await sql`INSERT INTO accesorios_actividades (accesorio_id, actividad) VALUES (1, 'correr')`.execute(db);
    await sql`INSERT INTO accesorios_fotos (accesorio_id, datos, guardada_en)
      VALUES (1, 'foto', NOW(3))`.execute(db);
    await sql`INSERT INTO rutas_accesorios (ruta_id, accesorio_id, automatico) VALUES (1, 1, 1)`.execute(db);

    // Al borrar el tipo, el accesorio queda sin tipo; al borrar el accesorio, se va lo suyo.
    await sql`DELETE FROM tipos_accesorio WHERE id = 1`.execute(db);
    expect((await sql`SELECT tipo_id FROM accesorios WHERE id = 1`.execute(db)).rows).toEqual([
      { tipo_id: null },
    ]);
    await sql`DELETE FROM accesorios WHERE id = 1`.execute(db);
    expect((await sql`SELECT * FROM accesorios_fotos`.execute(db)).rows).toEqual([]);
    expect((await sql`SELECT * FROM rutas_accesorios`.execute(db)).rows).toEqual([]);
    expect(await routes()).toEqual(stored);

    // Al borrar la cuenta se borran también sus accesorios y asociaciones.
    await sql`INSERT INTO tipos_accesorio (cuenta_id, nombre) VALUES (1, 'Bastones')`.execute(db);
    await sql`INSERT INTO accesorios (cuenta_id, tipo_id, modelo, precio_centimos, adquirido, creado_en)
      VALUES (1, 2, 'Ficticios', 5000, '2026-01-01', NOW(3))`.execute(db);
    await sql`INSERT INTO accesorios_actividades (accesorio_id, actividad) VALUES (2, 'senderismo')`.execute(db);
    await sql`INSERT INTO accesorios_fotos (accesorio_id, datos, guardada_en)
      VALUES (2, 'foto', NOW(3))`.execute(db);
    await sql`INSERT INTO rutas_accesorios (ruta_id, accesorio_id, automatico) VALUES (1, 2, 0)`.execute(db);
    await sql`DELETE FROM cuentas WHERE id = 1`.execute(db);
    for (const table of [
      "tipos_accesorio",
      "accesorios",
      "accesorios_actividades",
      "accesorios_fotos",
      "rutas_accesorios",
    ]) {
      expect((await sql`SELECT * FROM ${sql.table(table)}`.execute(db)).rows).toEqual([]);
    }
  });

  it("La clave de las etiquetas iguala mayúsculas y distingue acentos", async () => {
    await migrateToLatest(db, realMigrations, memoryLogger().logger);
    await storeRoute();
    const insert = (name: string) =>
      sql`INSERT INTO etiquetas (cuenta_id, nombre) VALUES (1, ${name})`.execute(db);
    for (const name of ["Monte", "Aragon", "Aragón", "Nino", "Niño", "🌲", "⛰️"]) {
      await insert(name);
    }

    for (const name of ["monte", "MONTE", "ARAGÓN"]) {
      await expect(insert(name)).rejects.toMatchObject({ code: "ER_DUP_ENTRY" });
    }
  });
});
