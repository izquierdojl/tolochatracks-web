import { type Kysely, sql } from "kysely";
import type { Migration } from "kysely/migration";

/** Tipos propios de cada cuenta, como «Zapatillas» o «Bastones». */
export const crearTiposAccesorio: Migration = {
  async up(db: Kysely<unknown>) {
    await db.schema
      .createTable("tipos_accesorio")
      .addColumn("id", "integer", (col) => col.unsigned().primaryKey().autoIncrement())
      .addColumn("cuenta_id", "integer", (col) => col.unsigned().notNull())
      .addColumn(
        "nombre",
        sql`varchar(40) character set utf8mb4 collate utf8mb4_uca1400_as_ci`,
        (col) => col.notNull(),
      )
      .addUniqueConstraint("tipos_accesorio_nombre", ["cuenta_id", "nombre"])
      .addForeignKeyConstraint(
        "tipos_accesorio_cuenta",
        ["cuenta_id"],
        "cuentas",
        ["id"],
        (fk) => fk.onDelete("cascade"),
      )
      .execute();
  },
  async down(db: Kysely<unknown>) {
    await db.schema.dropTable("tipos_accesorio").execute();
  },
};
