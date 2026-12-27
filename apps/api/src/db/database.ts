import { Kysely, MysqlDialect, sql } from "kysely";
import { createPool } from "mysql2";
import type { Config } from "../config.ts";
import type { Schema } from "./schema.ts";

export type Database = Kysely<Schema>;

export function createDatabase(db: Config["db"]): Database {
  const pool = createPool({
    host: db.host,
    port: db.port,
    database: db.name,
    user: db.user,
    password: db.password,
    charset: "utf8mb4",
    // El controlador interpreta y escribe las fechas como UTC...
    timezone: "Z",
    connectTimeout: 2000,
    connectionLimit: 10,
  });
  // ...y la sesión usa la misma zona, sin depender de la del servidor.
  pool.on("connection", (connection) => {
    connection.query("SET time_zone = '+00:00'");
  });
  return new Kysely<Schema>({ dialect: new MysqlDialect({ pool }) });
}

export async function pingDatabase(db: Database): Promise<void> {
  await sql`SELECT 1`.execute(db);
}
