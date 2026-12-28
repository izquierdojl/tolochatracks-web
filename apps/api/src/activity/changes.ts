// Del antes y el después a la lista de cambios que guarda el registro. Puro.
// Las notas solo llegan como un booleano: su texto nunca entra aquí.
import type { Activity } from "../calculations/types.ts";

export type ChangeValue = string | string[] | null;

export type Change =
  | { campo: string; antes: ChangeValue; despues: ChangeValue }
  | { campo: "notas" };

export interface RouteState {
  nombre: string | null;
  actividad: Activity;
  etiquetas: string[];
}

const sameValue = (left: ChangeValue, right: ChangeValue): boolean => {
  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right)) return false;
    return left.length === right.length && left.every((item) => right.includes(item));
  }
  return left === right;
};

export function compareFields(
  before: Record<string, ChangeValue | undefined>,
  after: Record<string, ChangeValue | undefined>,
): Change[] {
  const fields = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  const changes: Change[] = [];
  for (const campo of fields) {
    const antes = before[campo] ?? null;
    const despues = after[campo] ?? null;
    if (!sameValue(antes, despues)) changes.push({ campo, antes, despues });
  }
  return changes;
}

export function routeChanges(
  before: RouteState,
  after: RouteState,
  notesChanged: boolean,
): Change[] {
  const changes = compareFields(
    { nombre: before.nombre, actividad: before.actividad, etiquetas: before.etiquetas },
    { nombre: after.nombre, actividad: after.actividad, etiquetas: after.etiquetas },
  );
  if (notesChanged) changes.push({ campo: "notas" });
  return changes;
}
