import type { Migration } from "kysely/migration";

/**
 * Registro de migraciones, aplicadas por orden alfabético de su nombre.
 * Cómo escribirlas: docs/desarrollo.md.
 */
export const migrations: Record<string, Migration> = {};
