// Las consultas del historial y del detalle a la API pública.
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import type { RouteAccessory } from "../accessories/queries.ts";
import { api } from "../api/client.ts";
import type { Activity } from "./activities.ts";
import { withParams } from "./filters.ts";
import type { Figures, Period } from "./overview.ts";
import type { SplitConfig } from "./format.ts";

export interface Tag {
  id: number;
  nombre: string;
}

export interface CountedTag extends Tag {
  rutas: number;
}

export interface TrashedRoute extends ListedRoute {
  origen: "json" | "gpx";
  eliminadaEn: string;
  caducaEn: string;
}

interface TrashPage {
  rutas: TrashedRoute[];
  siguiente: string | null;
  total: number;
}

type Query = Record<string, string | string[]>;

const queryString = (filters: Query) => withParams(new URLSearchParams(), filters);

export interface ListedRoute {
  id: number;
  nombre: string | null;
  actividad: Activity;
  inicio: string;
  distanciaMetros: number;
  tiempoActivoSegundos: number;
  velocidadMediaTotal: number | null;
  desnivelPositivoMetros: number;
  miniatura: number[] | null;
  etiquetas: Tag[];
  accesorios: RouteAccessory[];
}

export interface Totals {
  rutas: number;
  distanciaMetros: number;
  tiempoActivoSegundos: number;
  desnivelPositivoMetros: number;
}

interface RoutePage {
  rutas: ListedRoute[];
  siguiente: string | null;
  totales: Totals;
}

export interface CalendarDay {
  fecha: string;
  rutas: number;
  actividades: Activity[];
  distanciaMetros: number;
}

export interface Calendar {
  mes: string;
  dias: CalendarDay[];
  totales: Totals;
}

export interface YearCalendar {
  anio: string;
  dias: CalendarDay[];
  totales: Totals;
}

export interface Overview {
  periodo: Period;
  desde: string;
  hasta: string;
  totales: Figures;
  tramos: (Figures & { desde: string })[];
  actividades: (Figures & { actividad: Activity })[];
  sinFiltros: { cuenta: number; periodo: number };
}

export interface RouteRecord {
  valor: number;
  ruta: { id: number; nombre: string | null; actividad: Activity; inicio: string };
}

export type Records = Record<"distancia" | "tiempoActivo" | "desnivelPositivo", RouteRecord | null>;

export type Coordinates = [lat: number, lon: number];

export interface Path {
  tramos: Coordinates[][];
  inicio: Coordinates | null;
  fin: Coordinates | null;
}

export interface Sample {
  x: number;
  y: number;
  lat: number;
  lon: number;
}

export interface Split {
  numero: number;
  distanciaMetros: number;
  duracionSegundos: number;
  velocidadMedia: number;
  altitudMediaMetros: number | null;
  completo: boolean;
  destacado: "masRapido" | "masLento" | null;
}

export interface Statistics {
  ruta: {
    id: number;
    nombre: string | null;
    actividad: Activity;
    origen: "json" | "gpx";
    inicio: string;
    fin: string;
    notas: string | null;
    etiquetas: Tag[];
    accesorios: RouteAccessory[];
  };
  resumen: {
    distanciaMetros: number;
    tiempoActivoSegundos: number;
    tiempoTotalSegundos: number;
    velocidadMedia: number;
    velocidadMediaTotal: number | null;
    velocidadMediaMovimiento: number | null;
    velocidadMaxima: number;
    desnivelPositivoMetros: number;
    desnivelNegativoMetros: number;
    altitudMinimaMetros: number | null;
    altitudMaximaMetros: number | null;
    puntosValidos: number;
  };
  parciales: Split[];
  parcialesOmitidos: boolean;
  pasoSugerido: number | null;
  porMinuto: { minuto: number; metros: number }[];
  porMinutoOmitido: boolean;
  series: Record<
    "distancia" | "velocidad" | "velocidadTiempo" | "altitud" | "altitudTiempo",
    Sample[]
  >;
}

export function useRouteList(filters: Query) {
  return useInfiniteQuery({
    queryKey: ["routes", filters],
    queryFn: ({ pageParam }) => {
      const query = queryString(filters);
      if (pageParam) query.set("cursor", pageParam);
      return api<RoutePage>(`/rutas?${query}`);
    },
    initialPageParam: "",
    getNextPageParam: (page) => page.siguiente ?? undefined,
    // Al cambiar un filtro se sigue viendo lo anterior hasta que llega lo nuevo.
    placeholderData: (previous) => previous,
    retry: false,
  });
}

export function useCalendar(filters: Query) {
  return useQuery({
    queryKey: ["calendar", filters],
    queryFn: () => api<Calendar>(`/rutas/calendario?${queryString(filters)}`),
    // Al cambiar de mes se sigue viendo el anterior hasta que llega el nuevo.
    placeholderData: (previous) => previous,
    retry: false,
  });
}

export function useOverview(request: Query, enabled: boolean) {
  return useQuery({
    queryKey: ["overview", request],
    queryFn: () => api<Overview>(`/estadisticas?${queryString(request)}`),
    // Al cambiar de periodo se sigue viendo el anterior hasta que llega el nuevo.
    placeholderData: (previous) => previous,
    enabled,
    retry: false,
  });
}

export function useRecords(filters: Query, enabled: boolean) {
  return useQuery({
    queryKey: ["records", filters],
    queryFn: () => api<Records>(`/estadisticas/records?${queryString(filters)}`),
    placeholderData: (previous) => previous,
    enabled,
    retry: false,
  });
}

export function useYearCalendar(filters: Query) {
  return useQuery({
    queryKey: ["calendar", "year", filters],
    queryFn: () => api<YearCalendar>(`/rutas/calendario/anual?${queryString(filters)}`),
    placeholderData: (previous) => previous,
    retry: false,
  });
}

export function useTags() {
  return useQuery({
    queryKey: ["tags"],
    queryFn: async () => (await api<{ etiquetas: CountedTag[] }>("/etiquetas")).etiquetas,
    retry: false,
  });
}

export function useTrash() {
  return useInfiniteQuery({
    queryKey: ["trash"],
    queryFn: ({ pageParam }) =>
      api<TrashPage>(`/papelera${pageParam ? `?cursor=${pageParam}` : ""}`),
    initialPageParam: "",
    getNextPageParam: (page) => page.siguiente ?? undefined,
    retry: false,
  });
}

/** Tras cambiar datos: se vuelve a pedir todo lo que puede haber cambiado. */
export function useRefresh() {
  const client = useQueryClient();
  return useCallback(
    () =>
      Promise.all(
        [
          "routes",
          "calendar",
          "tags",
          "trash",
          "statistics",
          "path",
          "overview",
          "records",
          "accessories",
          "accessory-types",
        ].map((key) => client.invalidateQueries({ queryKey: [key] })),
      ),
    [client],
  );
}

export function usePath(id: string) {
  return useQuery({
    queryKey: ["path", id],
    queryFn: () => api<Path>(`/rutas/${id}/trazado`),
    retry: false,
  });
}

/** Las cifras, con el paso con el que se calcularon los parciales. */
export function useStatistics(id: string, config: SplitConfig) {
  const query = useQuery({
    queryKey: ["statistics", id, config.mode, config.step],
    queryFn: async () => ({
      ...(await api<Statistics>(
        `/rutas/${id}/estadisticas?modo=${config.mode}&paso=${config.step}`,
      )),
      config,
    }),
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === id ? previous : undefined,
    retry: false,
  });
  // Si falla al cambiar de paso, se conserva lo que ya se había cargado.
  const [last, setLast] = useState<typeof query.data>(undefined);
  if (query.data && !query.isPlaceholderData && query.data !== last) setLast(query.data);
  const kept = last && String(last.ruta.id) === id ? last : undefined;
  return { ...query, data: query.data ?? kept };
}
