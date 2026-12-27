import type { Migration } from "kysely/migration";
import { crearCuentas } from "./0001_crear_cuentas.ts";
import { crearSesiones } from "./0002_crear_sesiones.ts";
import { crearArchivos } from "./0003_crear_archivos.ts";
import { crearArchivosPartes } from "./0004_crear_archivos_partes.ts";
import { crearRutas } from "./0005_crear_rutas.ts";
import { anadirMiniatura } from "./0006_anadir_miniatura.ts";

/**
 * Registro de migraciones, aplicadas por orden alfabético de su nombre.
 * Cómo escribirlas: docs/desarrollo.md.
 */
export const migrations: Record<string, Migration> = {
  "0001_crear_cuentas": crearCuentas,
  "0002_crear_sesiones": crearSesiones,
  "0003_crear_archivos": crearArchivos,
  "0004_crear_archivos_partes": crearArchivosPartes,
  "0005_crear_rutas": crearRutas,
  "0006_anadir_miniatura": anadirMiniatura,
};
