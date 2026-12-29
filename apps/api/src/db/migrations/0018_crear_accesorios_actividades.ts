import type { Kysely } from "kysely";
import type { Migration } from "kysely/migration";

/** Actividades en las que un accesorio se usa por defecto. */
export const crearAccesoriosActividades: Migration = {
  async up(db: Kysely<unknown>) {
    await db.schema
      .createTable("accesorios_actividades")
      .addColumn("accesorio_id", "integer", (col) => col.unsigned().notNull())
      .addColumn("actividad", "varchar(20)", (col) => col.notNull())
      .addPrimaryKeyConstraint("accesorios_actividades_pk", ["accesorio_id", "actividad"])
      .addForeignKeyConstraint(
        "accesorios_actividades_accesorio",
        ["accesorio_id"],
        "accesorios",
        ["id"],
        (fk) => fk.onDelete("cascade"),
      )
      .execute();
  },
  async down(db: Kysely<unknown>) {
    await db.schema.dropTable("accesorios_actividades").execute();
  },
};
