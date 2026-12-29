// Consultas de los accesorios a la API pública.
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client.ts";
import type { Activity } from "../tracks/activities.ts";

export interface RouteAccessory {
  id: number;
  modelo: string;
  automatico: boolean;
}

export interface AccessoryUsage {
  salidas: number;
  distanciaMetros: number;
  tiempoActivoSegundos: number;
  costePorSalidaCentimos: number | null;
  costePorKmCentimos: number | null;
}

export interface Accessory {
  id: number;
  modelo: string;
  descripcion: string | null;
  precioCentimos: number;
  adquirido: string;
  retirado: string | null;
  tipo: { id: number; nombre: string } | null;
  actividades: Activity[];
  fotoEn: string | null;
  /** Todas las rutas asociadas, también las de la papelera. */
  rutas: number;
  uso: AccessoryUsage;
}

export interface AccessoryType {
  id: number;
  nombre: string;
  accesorios: number;
}

export const accessoryPhotoUrl = (id: number, fotoEn: string) =>
  `/api/v1/accesorios/${id}/foto?v=${encodeURIComponent(fotoEn)}`;

export function useAccessories() {
  return useQuery({
    queryKey: ["accessories"],
    queryFn: async () => (await api<{ accesorios: Accessory[] }>("/accesorios")).accesorios,
    retry: false,
  });
}

export function useAccessory(id: number | undefined) {
  return useQuery({
    queryKey: ["accessories", id],
    queryFn: () => api<Accessory>(`/accesorios/${id}`),
    enabled: id !== undefined,
    retry: false,
  });
}

export function useAccessoryTypes() {
  return useQuery({
    queryKey: ["accessory-types"],
    queryFn: async () => (await api<{ tipos: AccessoryType[] }>("/tipos-accesorio")).tipos,
    retry: false,
  });
}

export function previousRoutesUrl(id: number, desde: string, activities: Activity[]) {
  const query = new URLSearchParams({ desde });
  for (const activity of activities) query.append("actividad", activity);
  return `/accesorios/${id}/rutas-anteriores?${query}`;
}

export function usePreviousRoutes(
  id: number,
  desde: string,
  activities: Activity[],
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["accessory-previous", id, desde, activities.join()],
    queryFn: () =>
      api<{ rutas: number }>(previousRoutesUrl(id, desde, activities)),
    enabled,
    retry: false,
  });
}
