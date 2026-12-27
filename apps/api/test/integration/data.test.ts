import { sql } from "kysely";
import { createConnection } from "mysql2/promise";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDatabase, type Database, pingDatabase } from "../../src/db/database.ts";
import { migrateToLatest } from "../../src/db/migrator.ts";
import { memoryLogger } from "../helpers.ts";
import { server, type TemporaryDatabase, temporaryDatabase } from "./helpers.ts";
import { testMigrations } from "./migrations.fixtures.ts";

let temp: TemporaryDatabase;
let db: Database;

beforeAll(async () => {
  temp = await temporaryDatabase();
  db = createDatabase(temp.config.db);
  await migrateToLatest(db, testMigrations, memoryLogger().logger);
});

afterAll(async () => {
  await db.destroy();
  await temp.drop();
});

describe("Texto y fechas sin pérdida", () => {
  it("la base de datos de los tests es MariaDB 12.3", async () => {
    await pingDatabase(db);
    const { rows } = await sql<{ version: string }>`SELECT VERSION() AS version`.execute(db);

    expect(rows[0]?.version).toMatch(/^12\.3\..*MariaDB/);
  });

  it("Texto con acentos y emojis: se lee exactamente lo guardado", async () => {
    const texto = "Peñarroya ⛰️🌲";
    await db.insertInto("notas").values({ texto }).execute();

    const row = await db.selectFrom("notas").select("texto").where("texto", "=", texto)
      .executeTakeFirstOrThrow();

    expect(row.texto).toBe(texto);
  });

  it("Instante en UTC: se lee el mismo aunque el servidor use otra zona horaria", async () => {
    const root = await createConnection(server);
    const [previous] = await root.query("SELECT @@global.time_zone AS zone");
    const zone = (previous as { zone: string }[])[0]?.zone ?? "SYSTEM";
    await root.query("SET GLOBAL time_zone = '+05:45'");
    const other = createDatabase(temp.config.db);
    try {
      const instante = new Date("2026-03-29T01:30:00.123Z");
      await other.insertInto("notas").values({ texto: "utc", instante }).execute();

      const row = await other
        .selectFrom("notas")
        .select(["instante", sql<string>`CAST(instante AS CHAR)`.as("stored")])
        .where("texto", "=", "utc")
        .executeTakeFirstOrThrow();

      expect((row.instante as Date).toISOString()).toBe(instante.toISOString());
      expect(row.stored).toBe("2026-03-29 01:30:00.123");
      const { rows } = await sql<{ zone: string }>`SELECT @@session.time_zone AS zone`.execute(other);
      expect(rows[0]?.zone).toBe("+00:00");
    } finally {
      await other.destroy();
      await root.query("SET GLOBAL time_zone = ?", [zone]);
      await root.end();
    }
  });
});
