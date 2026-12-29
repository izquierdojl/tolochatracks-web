import type { Migration } from "kysely/migration";
import { crearCuentas } from "./0001_crear_cuentas.ts";
import { crearSesiones } from "./0002_crear_sesiones.ts";
import { crearArchivos } from "./0003_crear_archivos.ts";
import { crearArchivosPartes } from "./0004_crear_archivos_partes.ts";
import { crearRutas } from "./0005_crear_rutas.ts";
import { anadirMiniatura } from "./0006_anadir_miniatura.ts";
import { anadirActividadCorregida } from "./0007_anadir_actividad_corregida.ts";
import { anadirNotas } from "./0008_anadir_notas.ts";
import { anadirEliminada } from "./0009_anadir_eliminada.ts";
import { crearEtiquetas } from "./0010_crear_etiquetas.ts";
import { crearRutasEtiquetas } from "./0011_crear_rutas_etiquetas.ts";
import { anadirVistaRutas } from "./0012_anadir_vista_rutas.ts";
import { crearAvatares } from "./0013_crear_avatares.ts";
import { crearRegistro } from "./0014_crear_registro.ts";
import { crearRegistroRutas } from "./0015_crear_registro_rutas.ts";
import { crearTiposAccesorio } from "./0016_crear_tipos_accesorio.ts";
import { crearAccesorios } from "./0017_crear_accesorios.ts";
import { crearAccesoriosActividades } from "./0018_crear_accesorios_actividades.ts";
import { crearAccesoriosFotos } from "./0019_crear_accesorios_fotos.ts";
import { crearRutasAccesorios } from "./0020_crear_rutas_accesorios.ts";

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
  "0007_anadir_actividad_corregida": anadirActividadCorregida,
  "0008_anadir_notas": anadirNotas,
  "0009_anadir_eliminada": anadirEliminada,
  "0010_crear_etiquetas": crearEtiquetas,
  "0011_crear_rutas_etiquetas": crearRutasEtiquetas,
  "0012_anadir_vista_rutas": anadirVistaRutas,
  "0013_crear_avatares": crearAvatares,
  "0014_crear_registro": crearRegistro,
  "0015_crear_registro_rutas": crearRegistroRutas,
  "0016_crear_tipos_accesorio": crearTiposAccesorio,
  "0017_crear_accesorios": crearAccesorios,
  "0018_crear_accesorios_actividades": crearAccesoriosActividades,
  "0019_crear_accesorios_fotos": crearAccesoriosFotos,
  "0020_crear_rutas_accesorios": crearRutasAccesorios,
};
