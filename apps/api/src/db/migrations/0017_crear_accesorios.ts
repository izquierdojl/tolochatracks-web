import { type Kysely, sql } from "kysely";
import type { Migration } from "kysely/migration";

/** Fichas de los accesorios de cada cuenta. El precio va en céntimos. */
export const crearAccesorios: Migration = {
  async up(db: Kysely<unknown>) {
    await db.schema
      .createTable("accesorios")
      .addColumn("id", "integer", (col) => col.unsigned().primaryKey().autoIncrement())
      .addColumn("cuenta_id", "integer", (col) => col.unsigned().notNull())
      .addColumn("tipo_id", "integer", (col) => col.unsigned())
      .addColumn("modelo", "varchar(100)", (col) => col.notNull())
      .addColumn("descripcion", "text")
      .addColumn("precio_centimos", sql`integer unsigned`, (col) => col.notNull())
      .addColumn("adquirido", sql`date`, (col) => col.notNull())
      .addColumn("retirado", sql`date`)
      .addColumn("creado_en", sql`datetime(3)`, (col) => col.notNull())
      .addIndex("accesorios_cuenta", ["cuenta_id", "modelo", "id"])
      .addIndex("accesorios_tipo", ["tipo_id"])
      .addForeignKeyConstraint("accesorios_cuenta", ["cuenta_id"], "cuentas", ["id"], (fk) =>
        fk.onDelete("cascade"),
      )
      .addForeignKeyConstraint(
        "accesorios_tipo",
        ["tipo_id"],
        "tipos_accesorio",
        ["id"],
        (fk) => fk.onDelete("set null"),
      )
      .execute();
  },
  async down(db: Kysely<unknown>) {
    await db.schema.dropTable("accesorios").execute();
  },
};
