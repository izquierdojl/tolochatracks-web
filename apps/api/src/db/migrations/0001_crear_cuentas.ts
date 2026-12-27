import { type Kysely, sql } from "kysely";
import type { Migration } from "kysely/migration";

export const crearCuentas: Migration = {
  async up(db: Kysely<unknown>) {
    await db.schema
      .createTable("cuentas")
      .addColumn("id", "integer", (col) => col.unsigned().primaryKey().autoIncrement())
      // Binaria: dos correos que solo difieren en acentos son distintos.
      .addColumn("correo", sql`varchar(254) character set utf8mb4 collate utf8mb4_bin`, (col) =>
        col.notNull().unique(),
      )
      .addColumn("nombre", "varchar(80)", (col) => col.notNull())
      .addColumn("clave_hash", "varchar(255)", (col) => col.notNull())
      .addColumn("clave_temporal", "boolean", (col) => col.notNull())
      .addColumn("clave_caduca_en", sql`datetime(3)`)
      .addColumn("rol", "varchar(20)", (col) => col.notNull())
      .addColumn("activa", "boolean", (col) => col.notNull())
      .addColumn("zona_horaria", "varchar(64)", (col) => col.notNull().defaultTo("Europe/Madrid"))
      .addColumn("creada_en", sql`datetime(3)`, (col) => col.notNull())
      .addColumn("ultimo_acceso_en", sql`datetime(3)`)
      .execute();
  },
  async down(db: Kysely<unknown>) {
    await db.schema.dropTable("cuentas").execute();
  },
};
