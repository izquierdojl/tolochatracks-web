// Los filtros del registro viven en la dirección; lo que no es válido se ignora.
import { isDate } from "../tracks/dates.ts";
import { ACTIVITY_ORIGINS, ACTIVITY_TYPES, type ActivityOrigin, type ActivityType } from "./types.ts";

export interface ActivityFilters {
  tipo: ActivityType | undefined;
  origen: ActivityOrigin | undefined;
  from: string | undefined;
  to: string | undefined;
  inverted: boolean;
  errors: boolean;
}

export function readActivityFilters(params: URLSearchParams): ActivityFilters {
  const tipo = ACTIVITY_TYPES.find((value) => value === params.get("tipo"));
  const origen = ACTIVITY_ORIGINS.find((value) => value === params.get("origen"));
  const day = (name: string) => {
    const value = params.get(name);
    return value !== null && isDate(value) ? value : undefined;
  };
  const from = day("desde");
  const to = day("hasta");
  return {
    tipo,
    origen,
    from,
    to,
    inverted: !!from && !!to && to < from,
    errors: params.get("errores") === "true",
  };
}

export function apiActivityFilters(filters: ActivityFilters): Record<string, string> {
  return {
    ...(filters.tipo ? { tipo: filters.tipo } : {}),
    ...(filters.origen ? { origen: filters.origen } : {}),
    ...(filters.from ? { desde: filters.from } : {}),
    ...(filters.to && !filters.inverted ? { hasta: filters.to } : {}),
    ...(filters.errors ? { errores: "true" } : {}),
  };
}

export const hasActivityFilters = (filters: ActivityFilters) =>
  Object.keys(apiActivityFilters(filters)).length > 0;
