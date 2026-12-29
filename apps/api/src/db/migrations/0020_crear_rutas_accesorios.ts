import type { Kysely } from "kysely";
import type { Migration } from "kysely/migration";

/** Asociaciones de accesorios con rutas; `automatico` distingue los puestos por el sistema. */
export const crearRutasAccesorios: Migration = {
  async up(db: Kysely<unknown>) {
    await db.schema
      .createTable("rutas_accesorios")
      .addColumn("ruta_id", "integer", (col) => col.unsigned().notNull())
      .addColumn("accesorio_id", "integer", (col) => col.unsigned().notNull())
      .addColumn("automatico", "boolean", (col) => col.notNull())
      .addPrimaryKeyConstraint("rutas_accesorios_pk", ["ruta_id", "accesorio_id"])
      .addIndex("rutas_accesorios_accesorio", ["accesorio_id"])
      .addForeignKeyConstraint(
        "rutas_accesorios_ruta",
        ["ruta_id"],
        "rutas",
        ["id"],
        (fk) => fk.onDelete("cascade"),
      )
      .addForeignKeyConstraint(
        "rutas_accesorios_accesorio",
        ["accesorio_id"],
        "accesorios",
        ["id"],
        (fk) => fk.onDelete("cascade"),
      )
      .execute();
  },
  async down(db: Kysely<unknown>) {
    await db.schema.dropTable("rutas_accesorios").execute();
  },
};
