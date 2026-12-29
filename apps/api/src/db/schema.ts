import type { ColumnType, Generated } from "kysely";
import type { Activity } from "../calculations/types.ts";

/** MariaDB devuelve 0 y 1: se convierten al leer la cuenta, en un único lugar. */
export type Bool = ColumnType<number | boolean, boolean, boolean>;

export type Role = "persona" | "administrador";

export type RouteView = "lista" | "tarjetas" | "calendario";

export interface AccountsTable {
  id: Generated<number>;
  correo: string;
  nombre: string;
  clave_hash: string;
  clave_temporal: Bool;
  /** Nulo: la contraseña no caduca. */
  clave_caduca_en: Date | null;
  rol: Role;
  activa: Bool;
  zona_horaria: string;
  creada_en: Date;
  ultimo_acceso_en: Date | null;
  vista_rutas: ColumnType<RouteView, RouteView | undefined, RouteView>;
}

export interface SessionsTable {
  id_hash: Buffer;
  cuenta_id: number;
  mantener: Bool;
  creada_en: Date;
  usada_en: Date;
}

export type FileKind = "original" | "trazado";

export interface FilesTable {
  id: Generated<number>;
  cuenta_id: number;
  tipo: FileKind;
  /** Tamaño sin comprimir. */
  bytes: number;
  creado_en: Date;
}

export interface FilePartsTable {
  archivo_id: number;
  numero: number;
  datos: Buffer;
}

export interface RoutesTable {
  id: Generated<number>;
  cuenta_id: number;
  original_id: number;
  trazado_id: number;
  origen: "json" | "gpx";
  app_id: string | null;
  actividad: Activity;
  nombre: string | null;
  inicio: Date;
  fin: Date;
  primer_punto_en: Date;
  ultimo_punto_en: Date;
  primera_lat: number;
  primera_lon: number;
  ultima_lat: number;
  ultima_lon: number;
  /** Metros y m/s. */
  distancia: number;
  velocidad_media: number;
  velocidad_maxima: number;
  desnivel_positivo: number;
  desnivel_negativo: number;
  velocidad_media_total: number | null;
  velocidad_media_movimiento: number | null;
  altitud_minima: number | null;
  altitud_maxima: number | null;
  tiempo_activo_ms: number;
  tiempo_total_ms: number;
  puntos: number;
  puntos_validos: number;
  calculo_version: number;
  importada_en: Date;
  /** Lista JSON de `tracks/thumbnail.ts`. */
  miniatura: string | null;
  /** La persona ha cambiado la actividad del archivo. */
  actividad_corregida: ColumnType<number | boolean, boolean | undefined, boolean>;
  notas: ColumnType<string | null, string | null | undefined, string | null>;
  /** Nulo: está en el historial. Si no, en la papelera desde entonces. */
  eliminada_en: ColumnType<Date | null, Date | null | undefined, Date | null>;
}

export interface TagsTable {
  id: Generated<number>;
  cuenta_id: number;
  nombre: string;
}

export interface RouteTagsTable {
  ruta_id: number;
  etiqueta_id: number;
}

export interface AvatarsTable {
  cuenta_id: number;
  datos: Buffer;
  guardado_en: Date;
}

export interface AccessoryTypesTable {
  id: Generated<number>;
  cuenta_id: number;
  nombre: string;
}

export interface AccessoriesTable {
  id: Generated<number>;
  cuenta_id: number;
  tipo_id: number | null;
  modelo: string;
  descripcion: string | null;
  precio_centimos: number;
  /** Día `AAAA-MM-DD`, leído siempre con `date_format`. */
  adquirido: string;
  /** Día `AAAA-MM-DD` o nulo; leído siempre con `date_format`. */
  retirado: string | null;
  creado_en: Date;
}

export interface AccessoryActivitiesTable {
  accesorio_id: number;
  actividad: Activity;
}

export interface AccessoryPhotosTable {
  accesorio_id: number;
  datos: Buffer;
  guardada_en: Date;
}

export interface RouteAccessoriesTable {
  ruta_id: number;
  accesorio_id: number;
  automatico: Bool;
}

export type ActivityType =
  | "importacion"
  | "ruta"
  | "etiqueta"
  | "accesorio"
  | "acceso"
  | "cuenta"
  | "descarga";

export type ActivityOrigin = "web" | "app" | "otro" | "administracion" | "sistema";

export interface RegistryTable {
  id: Generated<number>;
  cuenta_id: number;
  fecha: Date;
  tipo: ActivityType;
  suceso: string;
  origen: ActivityOrigin;
  error: Bool;
  archivo: string | null;
  datos: string | null;
  ip: string | null;
  navegador: string | null;
}

export interface RegistryRoutesTable {
  entrada_id: number;
  posicion: number;
  ruta_id: number | null;
  inicio: Date | null;
  actividad: Activity | null;
  resultado: string | null;
  nombre: string | null;
  datos: string | null;
}

export interface Schema {
  cuentas: AccountsTable;
  sesiones: SessionsTable;
  avatares: AvatarsTable;
  archivos: FilesTable;
  archivos_partes: FilePartsTable;
  rutas: RoutesTable;
  etiquetas: TagsTable;
  rutas_etiquetas: RouteTagsTable;
  tipos_accesorio: AccessoryTypesTable;
  accesorios: AccessoriesTable;
  accesorios_actividades: AccessoryActivitiesTable;
  accesorios_fotos: AccessoryPhotosTable;
  rutas_accesorios: RouteAccessoriesTable;
  registro: RegistryTable;
  registro_rutas: RegistryRoutesTable;
}
