import { type Kysely, sql } from "kysely";
import type { Migration } from "kysely/migration";

/** La foto de cada accesorio, aparte para no leerla al listar. */
export const crearAccesoriosFotos: Migration = {
  async up(db: Kysely<unknown>) {
    await db.schema
      .createTable("accesorios_fotos")
      .addColumn("accesorio_id", "integer", (col) => col.unsigned().notNull().primaryKey())
      .addColumn("datos", sql`mediumblob`, (col) => col.notNull())
      .addColumn("guardada_en", sql`datetime(3)`, (col) => col.notNull())
      .addForeignKeyConstraint(
        "accesorios_fotos_accesorio",
        ["accesorio_id"],
        "accesorios",
        ["id"],
        (fk) => fk.onDelete("cascade"),
      )
      .execute();
  },
  async down(db: Kysely<unknown>) {
    await db.schema.dropTable("accesorios_fotos").execute();
  },
};
