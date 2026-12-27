import { type Kysely, sql } from "kysely";
import type { Migration } from "kysely/migration";

export const crearSesiones: Migration = {
  async up(db: Kysely<unknown>) {
    await db.schema
      .createTable("sesiones")
      .addColumn("id_hash", sql`binary(32)`, (col) => col.primaryKey())
      // MariaDB crea el índice de la clave foránea.
      .addColumn("cuenta_id", "integer", (col) => col.unsigned().notNull())
      .addColumn("mantener", "boolean", (col) => col.notNull())
      .addColumn("creada_en", sql`datetime(3)`, (col) => col.notNull())
      .addColumn("usada_en", sql`datetime(3)`, (col) => col.notNull())
      .addForeignKeyConstraint("sesiones_cuenta", ["cuenta_id"], "cuentas", ["id"], (fk) =>
        fk.onDelete("cascade"),
      )
      .execute();
  },
  async down(db: Kysely<unknown>) {
    await db.schema.dropTable("sesiones").execute();
  },
};
