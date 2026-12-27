import { type Kysely, sql } from "kysely";
import type { Migration } from "kysely/migration";

export const crearArchivos: Migration = {
  async up(db: Kysely<unknown>) {
    await db.schema
      .createTable("archivos")
      .addColumn("id", "integer", (col) => col.unsigned().primaryKey().autoIncrement())
      .addColumn("cuenta_id", "integer", (col) => col.unsigned().notNull())
      .addColumn("tipo", "varchar(20)", (col) => col.notNull())
      .addColumn("bytes", "integer", (col) => col.unsigned().notNull())
      .addColumn("creado_en", sql`datetime(3)`, (col) => col.notNull())
      .addForeignKeyConstraint("archivos_cuenta", ["cuenta_id"], "cuentas", ["id"], (fk) =>
        fk.onDelete("cascade"),
      )
      .execute();
  },
  async down(db: Kysely<unknown>) {
    await db.schema.dropTable("archivos").execute();
  },
};
