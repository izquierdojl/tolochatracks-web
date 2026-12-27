// Las consultas del historial y del detalle a la API pública.
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api/client.ts";
import type { Activity } from "./activities.ts";
import type { SplitConfig } from "./format.ts";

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

export function useRouteList(filters: Record<string, string>) {
  return useInfiniteQuery({
    queryKey: ["routes", filters],
    queryFn: ({ pageParam }) => {
      const query = new URLSearchParams(filters);
      if (pageParam) query.set("cursor", pageParam);
      return api<RoutePage>(`/rutas?${query}`);
    },
    initialPageParam: "",
    getNextPageParam: (page) => page.siguiente ?? undefined,
    retry: false,
  });
}

export function useCalendar(filters: Record<string, string>) {
  return useQuery({
    queryKey: ["calendar", filters],
    queryFn: () => api<Calendar>(`/rutas/calendario?${new URLSearchParams(filters)}`),
    // Al cambiar de mes se sigue viendo el anterior hasta que llega el nuevo.
    placeholderData: (previous) => previous,
    retry: false,
  });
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
