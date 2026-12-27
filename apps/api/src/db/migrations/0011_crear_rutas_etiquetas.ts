import type { Kysely } from "kysely";
import type { Migration } from "kysely/migration";

export const crearRutasEtiquetas: Migration = {
  async up(db: Kysely<unknown>) {
    await db.schema
      .createTable("rutas_etiquetas")
      .addColumn("ruta_id", "integer", (col) => col.unsigned().notNull())
      .addColumn("etiqueta_id", "integer", (col) => col.unsigned().notNull())
      .addPrimaryKeyConstraint("rutas_etiquetas_pk", ["ruta_id", "etiqueta_id"])
      .addForeignKeyConstraint("rutas_etiquetas_ruta", ["ruta_id"], "rutas", ["id"], (fk) =>
        fk.onDelete("cascade"),
      )
      .addForeignKeyConstraint(
        "rutas_etiquetas_etiqueta",
        ["etiqueta_id"],
        "etiquetas",
        ["id"],
        (fk) => fk.onDelete("cascade"),
      )
      .execute();
  },
  async down(db: Kysely<unknown>) {
    await db.schema.dropTable("rutas_etiquetas").execute();
  },
};
