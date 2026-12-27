import { type Kysely, sql } from "kysely";
import type { Migration } from "kysely/migration";

/** Revertirla borra las notas. */
export const anadirNotas: Migration = {
  async up(db: Kysely<unknown>) {
    await db.schema.alterTable("rutas").addColumn("notas", sql`text`).execute();
  },
  async down(db: Kysely<unknown>) {
    await db.schema.alterTable("rutas").dropColumn("notas").execute();
  },
};
