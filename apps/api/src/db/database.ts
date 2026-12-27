import { Kysely, MysqlDialect, sql } from "kysely";
import { createPool } from "mysql2";
import type { Config } from "../config.ts";

// Sin tablas de negocio todavía: cada cambio añadirá los tipos de las suyas.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Database = Kysely<any>;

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
  return new Kysely({ dialect: new MysqlDialect({ pool }) });
}

export async function pingDatabase(db: Database): Promise<void> {
  await sql`SELECT 1`.execute(db);
}
