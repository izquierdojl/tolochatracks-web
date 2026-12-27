import { type Kysely, sql } from "kysely";
import type { Migration } from "kysely/migration";

export const crearArchivosPartes: Migration = {
  async up(db: Kysely<unknown>) {
    await db.schema
      .createTable("archivos_partes")
      .addColumn("archivo_id", "integer", (col) => col.unsigned().notNull())
      .addColumn("numero", sql`smallint unsigned`, (col) => col.notNull())
      // Partes pequeñas, para no depender de `max_allowed_packet`.
      .addColumn("datos", sql`mediumblob`, (col) => col.notNull())
      .addPrimaryKeyConstraint("archivos_partes_clave", ["archivo_id", "numero"])
      .addForeignKeyConstraint("archivos_partes_archivo", ["archivo_id"], "archivos", ["id"], (fk) =>
        fk.onDelete("cascade"),
      )
      .execute();
  },
  async down(db: Kysely<unknown>) {
    await db.schema.dropTable("archivos_partes").execute();
  },
};
