import { type Kysely, sql } from "kysely";
import type { Migration } from "kysely/migration";

/** Cuándo se envió a la papelera. Revertirla devuelve esas rutas al historial. */
export const anadirEliminada: Migration = {
  async up(db: Kysely<unknown>) {
    await db.schema.alterTable("rutas").addColumn("eliminada_en", sql`datetime(3)`).execute();
  },
  async down(db: Kysely<unknown>) {
    await db.schema.alterTable("rutas").dropColumn("eliminada_en").execute();
  },
};
