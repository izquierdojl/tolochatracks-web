import { type Kysely, sql } from "kysely";
import type { Migration } from "kysely/migration";

/** La forma del recorrido, para el listado. Se puede volver a calcular desde el trazado. */
export const anadirMiniatura: Migration = {
  async up(db: Kysely<unknown>) {
    await db.schema.alterTable("rutas").addColumn("miniatura", sql`text`).execute();
  },
  async down(db: Kysely<unknown>) {
    await db.schema.alterTable("rutas").dropColumn("miniatura").execute();
  },
};
