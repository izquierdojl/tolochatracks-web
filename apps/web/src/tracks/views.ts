import type { RouteView } from "../auth/session.ts";

export type HistoryView = RouteView | "anual";

const VIEWS: readonly string[] = ["lista", "tarjetas", "calendario", "anual"];
const isView = (value: string | null): value is HistoryView =>
  value !== null && VIEWS.includes(value);

/** La de la dirección, si es una vista; si no, la configurada en la cuenta. */
export const historyView = (asked: string | null, preferred: RouteView): HistoryView =>
  isView(asked) ? asked : preferred;
