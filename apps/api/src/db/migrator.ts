import { type Migration, type MigrationResultSet, Migrator } from "kysely/migration";
import type { Logger } from "../logger.ts";
import type { Database } from "./database.ts";

export type Migrations = Record<string, Migration>;

export class MigrationError extends Error {
  readonly migration: string | undefined;

  constructor(action: "aplicar" | "revertir", migration: string | undefined, cause: unknown) {
    const target = migration ? `la migración «${migration}»` : "las migraciones";
    const reason = cause instanceof Error ? cause.message : String(cause);
    super(`No se pudo ${action} ${target}: ${reason}`, { cause });
    this.name = "MigrationError";
    this.migration = migration;
  }
}

function migrator(db: Database, migrations: Migrations): Migrator {
  return new Migrator({
    db,
    provider: { getMigrations: () => Promise.resolve(migrations) },
  });
}

function unwrap(action: "aplicar" | "revertir", { error, results }: MigrationResultSet): string[] {
  if (error) {
    const failed = results?.find((result) => result.status === "Error");
    throw new MigrationError(action, failed?.migrationName, error);
  }
  return (results ?? []).map((result) => result.migrationName);
}

/**
 * Aplica lo pendiente, en orden y con bloqueo entre procesos. Va de una en una
 * para que una parada deje terminar la migración en curso y no empiece otra.
 */
export async function migrateToLatest(
  db: Database,
  migrations: Migrations,
  logger: Logger,
  signal?: AbortSignal,
): Promise<string[]> {
  const pending = migrator(db, migrations);
  const applied: string[] = [];
  for (;;) {
    signal?.throwIfAborted();
    const [name] = unwrap("aplicar", await pending.migrateUp());
    if (!name) return applied;
    logger.info(`Migración aplicada: ${name}`);
    applied.push(name);
  }
}

/** Revierte la última migración aplicada y devuelve su nombre, si había alguna. */
export async function revertLast(
  db: Database,
  migrations: Migrations,
): Promise<string | undefined> {
  return unwrap("revertir", await migrator(db, migrations).migrateDown())[0];
}
