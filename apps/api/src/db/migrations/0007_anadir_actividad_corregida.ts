import { type Kysely, sql } from "kysely";
import type { Migration } from "kysely/migration";

/** Si la persona ha cambiado la actividad: un reemplazo la conserva. */
export const anadirActividadCorregida: Migration = {
  async up(db: Kysely<unknown>) {
    await db.schema
      .alterTable("rutas")
      .addColumn("actividad_corregida", sql`boolean`, (col) => col.notNull().defaultTo(0))
      .execute();
  },
  async down(db: Kysely<unknown>) {
    await db.schema.alterTable("rutas").dropColumn("actividad_corregida").execute();
  },
};
