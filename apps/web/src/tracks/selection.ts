// Qué rutas cargadas están elegidas para actuar sobre ellas a la vez.

export const MAX_SELECTION = 100;

export interface Selection {
  ids: number[];
  /** No se ha podido elegir todo lo pedido. */
  limited: boolean;
}

export function toggle(ids: readonly number[], id: number): Selection {
  if (ids.includes(id)) return { ids: ids.filter((other) => other !== id), limited: false };
  if (ids.length >= MAX_SELECTION) return { ids: [...ids], limited: true };
  return { ids: [...ids, id], limited: false };
}

/** Las primeras cargadas, hasta el máximo. */
export const selectAll = (loaded: readonly number[]): Selection => ({
  ids: loaded.slice(0, MAX_SELECTION),
  limited: loaded.length > MAX_SELECTION,
});

/** Las que siguen cargadas. */
export const present = (ids: readonly number[], loaded: readonly number[]) => {
  const shown = new Set(loaded);
  return ids.filter((id) => shown.has(id));
};

export const routeCount = (count: number) => `${count} ${count === 1 ? "ruta" : "rutas"}`;
