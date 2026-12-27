import type { Migration } from "kysely/migration";
import { crearCuentas } from "./0001_crear_cuentas.ts";
import { crearSesiones } from "./0002_crear_sesiones.ts";

/**
 * Registro de migraciones, aplicadas por orden alfabético de su nombre.
 * Cómo escribirlas: docs/desarrollo.md.
 */
export const migrations: Record<string, Migration> = {
  "0001_crear_cuentas": crearCuentas,
  "0002_crear_sesiones": crearSesiones,
};
