// Preferencias de visualización, en el navegador como el tema.
import type { SplitConfig, SplitMode } from "./format.ts";
import { MAP_PROVIDERS, type MapProviderId } from "./providers.ts";

export const MAP_KEY = "tolochatracks.mapa";
export const SPLITS_KEY = "tolochatracks.parciales";

export const SPLIT_STEPS: Record<SplitMode, number[]> = {
  distancia: [100, 200, 500, 1000, 5000, 10000],
  tiempo: [60, 300, 600, 900, 1200, 1800, 2700, 3600],
};
export const DEFAULT_STEPS: Record<SplitMode, number> = { distancia: 1000, tiempo: 300 };

/** El navegador puede impedir el acceso al almacenamiento: entonces no se recuerda. */
function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function save(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // La elección vale durante esta visita.
  }
}

export function readMapProvider(): MapProviderId {
  const stored = read(MAP_KEY);
  return MAP_PROVIDERS.find((provider) => provider.id === stored)?.id ?? "osm";
}

export const saveMapProvider = (id: MapProviderId) => save(MAP_KEY, id);

export function readSplitConfig(): SplitConfig {
  const [mode, step] = read(SPLITS_KEY)?.split(":") ?? [];
  if ((mode === "distancia" || mode === "tiempo") && SPLIT_STEPS[mode].includes(Number(step))) {
    return { mode, step: Number(step) };
  }
  return { mode: "distancia", step: DEFAULT_STEPS.distancia };
}

export const saveSplitConfig = ({ mode, step }: SplitConfig) =>
  save(SPLITS_KEY, `${mode}:${step}`);
