// Los filtros viven en la dirección de la página. Lo que no es válido se ignora.
import { ACTIVITIES, type Activity } from "./activities.ts";
import { isDate } from "./dates.ts";

export interface Filters {
  activity: Activity | undefined;
  /** Lo que hay en la dirección y es una fecha, para los controles. */
  from: string | undefined;
  to: string | undefined;
  /** La fecha final es anterior a la inicial: no se aplica. */
  inverted: boolean;
}

export function readFilters(params: URLSearchParams): Filters {
  const activity = ACTIVITIES.find((value) => value === params.get("actividad"));
  const day = (name: string) => {
    const value = params.get(name);
    return value !== null && isDate(value) ? value : undefined;
  };
  const from = day("desde");
  const to = day("hasta");
  return { activity, from, to, inverted: !!from && !!to && to < from };
}

/** Los que se piden a la API. */
export function apiFilters({ activity, from, to, inverted }: Filters): Record<string, string> {
  return {
    ...(activity ? { actividad: activity } : {}),
    ...(from ? { desde: from } : {}),
    ...(to && !inverted ? { hasta: to } : {}),
  };
}

export const hasFilters = (filters: Filters) => Object.keys(apiFilters(filters)).length > 0;

/** Copia de la dirección con los cambios; lo vacío se quita. */
export function withParams(
  params: URLSearchParams,
  changes: Record<string, string | undefined>,
): URLSearchParams {
  const next = new URLSearchParams(params);
  for (const [name, value] of Object.entries(changes)) {
    if (value) next.set(name, value);
    else next.delete(name);
  }
  return next;
}
