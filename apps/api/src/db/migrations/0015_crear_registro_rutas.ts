import { type Kysely, sql } from "kysely";
import type { Migration } from "kysely/migration";

/** Las rutas afectadas por una entrada del registro, en su orden. */
export const crearRegistroRutas: Migration = {
  async up(db: Kysely<unknown>) {
    await db.schema
      .createTable("registro_rutas")
      .addColumn("entrada_id", "integer", (col) => col.unsigned().notNull())
      .addColumn("posicion", "integer", (col) => col.unsigned().notNull())
      .addColumn("ruta_id", "integer", (col) => col.unsigned())
      .addColumn("inicio", sql`datetime(3)`)
      .addColumn("actividad", "varchar(20)")
      .addColumn("resultado", "varchar(20)")
      .addColumn("nombre", "varchar(200)")
      .addColumn("datos", sql`longtext`)
      .addPrimaryKeyConstraint("registro_rutas_pk", ["entrada_id", "posicion"])
      .addForeignKeyConstraint("registro_rutas_entrada", ["entrada_id"], "registro", ["id"], (fk) =>
        fk.onDelete("cascade"),
      )
      .addForeignKeyConstraint("registro_rutas_ruta", ["ruta_id"], "rutas", ["id"], (fk) =>
        fk.onDelete("set null"),
      )
      .execute();
  },
  async down(db: Kysely<unknown>) {
    await db.schema.dropTable("registro_rutas").execute();
  },
};
