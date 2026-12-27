import { randomUUID } from "node:crypto";
import { createConnection } from "mysql2/promise";
import { type Config, loadConfig } from "../../src/config.ts";

export const server = {
  host: process.env.TEST_DB_HOST ?? "127.0.0.1",
  port: Number(process.env.TEST_DB_PORT ?? 3307),
  user: process.env.TEST_DB_USER ?? "root",
  password: process.env.TEST_DB_PASSWORD ?? "test",
};

/** Administrador ficticio que crea `start` en una base de datos vacía. */
export const testAdmin = { email: "admin@example.org", password: "pinos-de-tolocha-2026" };

async function admin(statement: string): Promise<void> {
  const connection = await createConnection(server);
  try {
    await connection.query(statement);
  } finally {
    await connection.end();
  }
}

/** Cada test usa una base de datos propia y solo borra la que él ha creado. */
export async function temporaryDatabase() {
  const name = `tt_test_${randomUUID().replaceAll("-", "")}`;
  await admin(`CREATE DATABASE \`${name}\` CHARACTER SET utf8mb4`);
  const config: Config = loadConfig({
    HOST: "127.0.0.1",
    DB_HOST: server.host,
    DB_PORT: String(server.port),
    DB_NAME: name,
    DB_USER: server.user,
    DB_PASSWORD: server.password,
    ADMIN_EMAIL: testAdmin.email,
    ADMIN_PASSWORD: testAdmin.password,
  });
  return {
    name,
    config: { ...config, port: 0 },
    drop: () => admin(`DROP DATABASE IF EXISTS \`${name}\``),
  };
}

export type TemporaryDatabase = Awaited<ReturnType<typeof temporaryDatabase>>;
