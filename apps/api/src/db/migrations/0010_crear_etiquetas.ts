import { type Kysely, sql } from "kysely";
import type { Migration } from "kysely/migration";

export const crearEtiquetas: Migration = {
  async up(db: Kysely<unknown>) {
    await db.schema
      .createTable("etiquetas")
      .addColumn("id", "integer", (col) => col.unsigned().primaryKey().autoIncrement())
      .addColumn("cuenta_id", "integer", (col) => col.unsigned().notNull())
      // La clave única iguala mayúsculas y distingue acentos.
      .addColumn(
        "nombre",
        sql`varchar(40) character set utf8mb4 collate utf8mb4_uca1400_as_ci`,
        (col) => col.notNull(),
      )
      .addUniqueConstraint("etiquetas_nombre", ["cuenta_id", "nombre"])
      .addForeignKeyConstraint("etiquetas_cuenta", ["cuenta_id"], "cuentas", ["id"], (fk) =>
        fk.onDelete("cascade"),
      )
      .execute();
  },
  async down(db: Kysely<unknown>) {
    await db.schema.dropTable("etiquetas").execute();
  },
};
