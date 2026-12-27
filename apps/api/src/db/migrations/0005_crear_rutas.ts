import { type CreateTableBuilder, type Kysely, sql } from "kysely";
import type { Migration } from "kysely/migration";

export const crearRutas: Migration = {
  async up(db: Kysely<unknown>) {
    let table: CreateTableBuilder<"rutas", string> = db.schema
      .createTable("rutas")
      .addColumn("id", "integer", (col) => col.unsigned().primaryKey().autoIncrement())
      .addColumn("cuenta_id", "integer", (col) => col.unsigned().notNull())
      .addColumn("original_id", "integer", (col) => col.unsigned().notNull())
      .addColumn("trazado_id", "integer", (col) => col.unsigned().notNull())
      .addColumn("origen", "varchar(10)", (col) => col.notNull())
      .addColumn("app_id", sql`varchar(100) character set utf8mb4 collate utf8mb4_bin`)
      .addColumn("actividad", "varchar(20)", (col) => col.notNull())
      .addColumn("nombre", "varchar(200)");
    for (const column of ["inicio", "fin", "primer_punto_en", "ultimo_punto_en"]) {
      table = table.addColumn(column, sql`datetime(3)`, (col) => col.notNull());
    }
    for (const column of [
      "primera_lat",
      "primera_lon",
      "ultima_lat",
      "ultima_lon",
      "distancia",
      "velocidad_media",
      "velocidad_maxima",
      "desnivel_positivo",
      "desnivel_negativo",
    ]) {
      table = table.addColumn(column, sql`double`, (col) => col.notNull());
    }
    for (const column of [
      "velocidad_media_total",
      "velocidad_media_movimiento",
      "altitud_minima",
      "altitud_maxima",
    ]) {
      table = table.addColumn(column, sql`double`);
    }
    await table
      .addColumn("tiempo_activo_ms", "bigint", (col) => col.notNull())
      .addColumn("tiempo_total_ms", "bigint", (col) => col.notNull())
      .addColumn("puntos", "integer", (col) => col.unsigned().notNull())
      .addColumn("puntos_validos", "integer", (col) => col.unsigned().notNull())
      .addColumn("calculo_version", sql`smallint unsigned`, (col) => col.notNull())
      .addColumn("importada_en", sql`datetime(3)`, (col) => col.notNull())
      .addUniqueConstraint("rutas_app", ["cuenta_id", "app_id"])
      .addIndex("rutas_primer_punto", ["cuenta_id", "primer_punto_en"])
      .addForeignKeyConstraint("rutas_cuenta", ["cuenta_id"], "cuentas", ["id"], (fk) =>
        fk.onDelete("cascade"),
      )
      // En cascada: sin ella MariaDB impide borrar la cuenta.
      .addForeignKeyConstraint("rutas_original", ["original_id"], "archivos", ["id"], (fk) =>
        fk.onDelete("cascade"),
      )
      .addForeignKeyConstraint("rutas_trazado", ["trazado_id"], "archivos", ["id"], (fk) =>
        fk.onDelete("cascade"),
      )
      .execute();
  },
  async down(db: Kysely<unknown>) {
    await db.schema.dropTable("rutas").execute();
  },
};
