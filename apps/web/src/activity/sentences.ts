import { ACTIVITY_LABELS } from "../tracks/activities.ts";
import { isDate, longDate } from "../tracks/dates.ts";
import type {
  ActivityChange,
  ActivityEntry,
  ActivityOrigin,
  ActivityRoute,
  ActivityType,
  ChangeValue,
} from "./types.ts";

export const ORIGIN_LABELS: Record<ActivityOrigin, string> = {
  web: "Web",
  app: "App",
  otro: "Otro",
  administracion: "Un administrador",
  sistema: "Sistema",
};

export const TYPE_LABELS: Record<ActivityType, string> = {
  importacion: "Importaciones",
  ruta: "Rutas",
  etiqueta: "Etiquetas",
  accesorio: "Accesorios",
  acceso: "Accesos",
  cuenta: "Cuenta",
  descarga: "Descargas",
};

const PHRASES: Record<ActivityType, Record<string, string>> = {
  importacion: {
    importar: "Importación",
    reemplazar: "Reemplazo",
    restaurar: "Restauración",
  },
  ruta: {
    editada: "Edición de una ruta",
    papelera: "Envío a la papelera",
    restaurada: "Restauración de una ruta",
    eliminada: "Eliminación definitiva de una ruta",
    papelera_vaciada: "Vaciado de la papelera",
    caducada: "Eliminación de una ruta caducada",
  },
  etiqueta: {
    lote: "Cambio de etiquetas en una ruta",
    renombrada: "Renombrado de una etiqueta",
    unida: "Unión de etiquetas",
    eliminada: "Eliminación de una etiqueta",
  },
  accesorio: {
    creado: "Creación de un accesorio",
    editado: "Edición de un accesorio",
    retirado: "Retirada de un accesorio",
    reactivado: "Reactivación de un accesorio",
    eliminado: "Eliminación de un accesorio",
    foto: "Foto de un accesorio guardada",
    foto_quitada: "Foto de un accesorio quitada",
    lote: "Cambio de accesorios en una ruta",
    tipo_renombrado: "Renombrado de un tipo de accesorio",
    tipo_unido: "Unión de tipos de accesorio",
    tipo_eliminado: "Eliminación de un tipo de accesorio",
  },
  acceso: {
    entrada: "Inicio de sesión",
    salida: "Cierre de sesión",
    rechazado: "Acceso rechazado",
    clave_cambiada: "Cambio de contraseña",
    clave_temporal: "Contraseña temporal asignada",
    clave_recuperada: "Recuperación de administrador",
    desactivada: "Cuenta desactivada",
    reactivada: "Cuenta reactivada",
    registro_vaciado: "Vaciado del registro",
  },
  cuenta: {
    datos: "Cambio de datos de la cuenta",
    avatar: "Avatar guardado",
    avatar_quitado: "Avatar quitado",
  },
  descarga: {
    gpx: "Descarga en GPX",
    json: "Descarga en JSON",
    original: "Descarga del archivo original",
  },
};

/** Los sucesos que pueden abarcar varias rutas, cuando es así. */
const PLURAL_PHRASES: Partial<Record<ActivityType, Record<string, string>>> = {
  ruta: {
    restaurada: "Restauración de varias rutas",
    caducada: "Eliminación de varias rutas caducadas",
  },
  etiqueta: { lote: "Cambio de etiquetas en varias rutas" },
  accesorio: { lote: "Cambio de accesorios en varias rutas" },
};

/** Una frase en español para cada suceso; si no se conoce, «Actividad». */
export function sentence(
  entry: Pick<ActivityEntry, "tipo" | "suceso" | "numeroRutas">,
): string {
  const plural = PLURAL_PHRASES[entry.tipo]?.[entry.suceso];
  if (plural && entry.numeroRutas > 1) return plural;
  return PHRASES[entry.tipo]?.[entry.suceso] ?? "Actividad";
}

export const RESULT_LABELS: Record<string, string> = {
  importada: "Importada",
  reemplazada: "Reemplazada",
  repetida: "Repetida",
  papelera: "En la papelera",
  restaurada: "Restaurada",
  rechazada: "Rechazada",
};

export const REJECTION_LABELS: Record<string, string> = {
  CLAVE: "Contraseña incorrecta",
  DESACTIVADA: "Cuenta desactivada",
  CADUCADA: "Contraseña temporal caducada",
};

const FIELD_LABELS: Record<string, string> = {
  nombre: "Nombre",
  actividad: "Actividad",
  etiquetas: "Etiquetas",
  notas: "Notas",
  correo: "Correo",
  rol: "Rol",
  zonaHoraria: "Zona horaria",
  vistaRutas: "Vista por defecto",
  modelo: "Modelo",
  tipo: "Tipo",
  actividades: "Actividades",
  adquirido: "Fecha de adquisición",
  precio: "Precio",
  descripcion: "Descripción",
  accesorios: "Accesorios",
};

export const fieldLabel = (campo: string): string => FIELD_LABELS[campo] ?? campo;

export function formatChangeValue(campo: string, value: ChangeValue | undefined): string {
  if (value === null || value === undefined) return "—";
  if (campo === "actividades") {
    const list = Array.isArray(value) ? value : [value];
    if (!list.length) return "ninguna";
    return list
      .map((item) => ACTIVITY_LABELS[item as keyof typeof ACTIVITY_LABELS] ?? item)
      .join(", ");
  }
  if (Array.isArray(value)) return value.length ? value.join(", ") : "ninguna";
  if (campo === "rol") {
    return value === "administrador" ? "Administrador" : value === "persona" ? "Persona" : value;
  }
  if (campo === "vistaRutas") {
    return value === "lista" ? "Lista" : value === "tarjetas" ? "Tarjetas" : value === "calendario" ? "Calendario" : value;
  }
  if (campo === "actividad" && value in ACTIVITY_LABELS) {
    return ACTIVITY_LABELS[value as keyof typeof ACTIVITY_LABELS];
  }
  if ((campo === "fecha" || campo === "adquirido") && isDate(value)) return longDate(value);
  return value === "" ? "—" : value;
}

export function routeTitle(route: ActivityRoute): string {
  if (route.nombre) return route.nombre;
  if (route.actividad) return ACTIVITY_LABELS[route.actividad];
  return "Ruta sin nombre";
}

export function changeText(change: ActivityChange): string {
  if (change.campo === "notas") return "Notas cambiadas";
  if (change.campo === "precio") return "Precio cambiado";
  if (change.campo === "descripcion") return "Descripción cambiada";
  return `${fieldLabel(change.campo)}: ${formatChangeValue(change.campo, change.antes)} → ${formatChangeValue(change.campo, change.despues)}`;
}
