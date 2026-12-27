import type { Kysely } from "kysely";
import type { Migration } from "kysely/migration";

/** Vista con la que se abre el historial. Las cuentas existentes quedan en la lista. */
export const anadirVistaRutas: Migration = {
  async up(db: Kysely<unknown>) {
    await db.schema
      .alterTable("cuentas")
      .addColumn("vista_rutas", "varchar(20)", (col) => col.notNull().defaultTo("lista"))
      .execute();
  },
  async down(db: Kysely<unknown>) {
    await db.schema.alterTable("cuentas").dropColumn("vista_rutas").execute();
  },
};
