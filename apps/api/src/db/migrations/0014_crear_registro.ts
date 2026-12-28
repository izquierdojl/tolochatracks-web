import { type Kysely, sql } from "kysely";
import type { Migration } from "kysely/migration";

/** Una fila por entrada del registro de una cuenta. */
export const crearRegistro: Migration = {
  async up(db: Kysely<unknown>) {
    await db.schema
      .createTable("registro")
      .addColumn("id", "integer", (col) => col.unsigned().primaryKey().autoIncrement())
      .addColumn("cuenta_id", "integer", (col) => col.unsigned().notNull())
      .addColumn("fecha", sql`datetime(3)`, (col) => col.notNull())
      .addColumn("tipo", "varchar(20)", (col) => col.notNull())
      .addColumn("suceso", "varchar(40)", (col) => col.notNull())
      .addColumn("origen", "varchar(20)", (col) => col.notNull())
      .addColumn("error", "boolean", (col) => col.notNull())
      .addColumn("archivo", "varchar(255)")
      .addColumn("datos", sql`longtext`)
      .addColumn("ip", "varchar(45)")
      .addColumn("navegador", "varchar(300)")
      .addForeignKeyConstraint("registro_cuenta", ["cuenta_id"], "cuentas", ["id"], (fk) =>
        fk.onDelete("cascade"),
      )
      .addIndex("registro_cuenta_fecha", ["cuenta_id", "fecha", "id"])
      .addIndex("registro_fecha", ["fecha"])
      .execute();
  },
  async down(db: Kysely<unknown>) {
    await db.schema.dropTable("registro").execute();
  },
};
