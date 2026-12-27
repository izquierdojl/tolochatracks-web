import { type Kysely, sql } from "kysely";
import type { Migration } from "kysely/migration";

/** Aparte de `cuentas`, que se lee entera en cada petición privada. */
export const crearAvatares: Migration = {
  async up(db: Kysely<unknown>) {
    await db.schema
      .createTable("avatares")
      .addColumn("cuenta_id", "integer", (col) => col.unsigned().notNull().primaryKey())
      .addColumn("datos", sql`mediumblob`, (col) => col.notNull())
      .addColumn("guardado_en", sql`datetime(3)`, (col) => col.notNull())
      .addForeignKeyConstraint("avatares_cuenta", ["cuenta_id"], "cuentas", ["id"], (fk) =>
        fk.onDelete("cascade"),
      )
      .execute();
  },
  async down(db: Kysely<unknown>) {
    await db.schema.dropTable("avatares").execute();
  },
};
