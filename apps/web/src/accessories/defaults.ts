// La misma regla que la API al cambiar la actividad de una ruta, para preparar el formulario.
import type { Activity } from "../tracks/activities.ts";
import { zonedParts } from "../tracks/format.ts";

export interface DefaultAccessory {
  id: number;
  modelo: string;
  actividades: Activity[];
  retirado: string | null;
  adquirido: string;
}

export interface SelectedAccessory {
  id: number;
  modelo: string;
  automatico: boolean;
}

export interface Recalculated {
  selection: SelectedAccessory[];
  removed: string[];
  added: string[];
}

const two = (value: number) => String(value).padStart(2, "0");

/** El día `AAAA-MM-DD` de un instante en la zona horaria de la cuenta. */
export function localDay(instant: string, timeZone: string): string {
  const { year, month, day } = zonedParts(instant, timeZone);
  return `${year}-${two(month)}-${two(day)}`;
}

/** El día de hoy en la zona horaria de la cuenta. */
export const todayIn = (timeZone: string, now = new Date()): string =>
  localDay(now.toISOString(), timeZone);

/**
 * Quita los automáticos, conserva los puestos a mano y añade los que la nueva
 * actividad usa por defecto, adquiridos el día de la ruta o antes.
 */
export function recalculateSelection(
  selected: readonly SelectedAccessory[],
  available: readonly DefaultAccessory[],
  activity: Activity,
  routeDay: string,
): Recalculated {
  const manual = selected.filter((item) => !item.automatico);
  const manualIds = new Set(manual.map((item) => item.id));
  const defaults = available
    .filter(
      (item) =>
        item.retirado === null &&
        item.actividades.includes(activity) &&
        item.adquirido <= routeDay,
    )
    .map((item) => ({ id: item.id, modelo: item.modelo, automatico: true }));
  const next: SelectedAccessory[] = [
    ...manual,
    ...defaults.filter((item) => !manualIds.has(item.id)),
  ].sort(
    (a, b) =>
      a.modelo.localeCompare(b.modelo, "es", { sensitivity: "base" }) || a.id - b.id,
  );
  const oldIds = new Set(selected.map((item) => item.id));
  const newIds = new Set(next.map((item) => item.id));
  return {
    selection: next,
    removed: selected.filter((item) => !newIds.has(item.id)).map((item) => item.modelo),
    added: next.filter((item) => !oldIds.has(item.id)).map((item) => item.modelo),
  };
}
