import { sql } from "kysely";
import type { Migrations } from "../../src/db/migrator.ts";

/**
 * Migraciones que solo existen en los tests, con un cambio de esquema cada una.
 * Su numeración las deja después de las reales.
 */
export const testMigrations: Migrations = {
  "9001_crear_notas": {
    up: async (db) => {
      await db.schema
        .createTable("notas")
        .addColumn("id", "integer", (col) => col.primaryKey().autoIncrement())
        .addColumn("texto", "varchar(200)", (col) => col.notNull())
        .addColumn("instante", sql`datetime(3)`)
        .execute();
    },
    down: async (db) => {
      await db.schema.dropTable("notas").execute();
    },
  },
  "9002_indice_instante": {
    up: async (db) => {
      await db.schema.createIndex("notas_instante").on("notas").column("instante").execute();
    },
    down: async (db) => {
      await db.schema.dropIndex("notas_instante").on("notas").execute();
    },
  },
};
