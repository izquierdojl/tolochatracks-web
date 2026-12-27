// Los filtros viven en la dirección de la página. Lo que no es válido se ignora.
import { ACTIVITIES, type Activity } from "./activities.ts";
import { isDate } from "./dates.ts";

export const MAX_SEARCH_LENGTH = 200;
const MAX_TAGS = 20;
const MAX_ID = 4_294_967_295;

export interface Filters {
  activity: Activity | undefined;
  /** Lo que hay en la dirección y es una fecha, para los controles. */
  from: string | undefined;
  to: string | undefined;
  /** La fecha final es anterior a la inicial: no se aplica. */
  inverted: boolean;
  /** Tal como está escrito; solo con espacios no cuenta. */
  text: string | undefined;
  /** Identificadores de etiquetas. */
  tags: number[];
}

export function readFilters(params: URLSearchParams): Filters {
  const activity = ACTIVITIES.find((value) => value === params.get("actividad"));
  const day = (name: string) => {
    const value = params.get(name);
    return value !== null && isDate(value) ? value : undefined;
  };
  const from = day("desde");
  const to = day("hasta");
  const search = params.get("texto") ?? "";
  const text = search.trim() && [...search].length <= MAX_SEARCH_LENGTH ? search : undefined;
  const ids = params
    .getAll("etiqueta")
    .filter((value) => /^[1-9]\d{0,9}$/.test(value))
    .map(Number)
    .filter((id) => id <= MAX_ID);
  const tags = [...new Set(ids)].slice(0, MAX_TAGS);
  return { activity, from, to, inverted: !!from && !!to && to < from, text, tags };
}

/** Sin las etiquetas que la cuenta no tiene, como cualquier otro filtro no válido. */
export const knownTags = (filters: Filters, tags: readonly { id: number }[]): Filters => ({
  ...filters,
  tags: filters.tags.filter((id) => tags.some((tag) => tag.id === id)),
});

/** Los que comparten la lista y el calendario. */
export function commonFilters({ activity, text, tags }: Filters): Record<string, string | string[]> {
  return {
    ...(activity ? { actividad: activity } : {}),
    ...(text ? { texto: text } : {}),
    ...(tags.length ? { etiqueta: tags.map(String) } : {}),
  };
}

/** Los que se piden a la API. */
export function apiFilters(filters: Filters): Record<string, string | string[]> {
  const { from, to, inverted } = filters;
  return {
    ...commonFilters(filters),
    ...(from ? { desde: from } : {}),
    ...(to && !inverted ? { hasta: to } : {}),
  };
}

export const hasFilters = (filters: Filters) => Object.keys(apiFilters(filters)).length > 0;

/** Copia de la dirección con los cambios; lo vacío se quita y una lista se repite. */
export function withParams(
  params: URLSearchParams,
  changes: Record<string, string | string[] | undefined>,
): URLSearchParams {
  const next = new URLSearchParams(params);
  for (const [name, value] of Object.entries(changes)) {
    if (Array.isArray(value)) {
      next.delete(name);
      for (const item of value) next.append(name, item);
    } else if (value) next.set(name, value);
    else next.delete(name);
  }
  return next;
}
