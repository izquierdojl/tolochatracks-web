import { Bike, Footprints, type LucideIcon, Mountain, Route, Zap } from "lucide-react";

export const ACTIVITIES = ["correr", "caminar", "senderismo", "bicicleta", "otras"] as const;
export type Activity = (typeof ACTIVITIES)[number];

export const ACTIVITY_LABELS: Record<Activity, string> = {
  correr: "Correr",
  caminar: "Caminar",
  senderismo: "Senderismo",
  bicicleta: "Bicicleta",
  otras: "Otras",
};

export const ACTIVITY_ICONS: Record<Activity, LucideIcon> = {
  correr: Zap,
  caminar: Footprints,
  senderismo: Mountain,
  bicicleta: Bike,
  otras: Route,
};

/** En las demás se muestra la velocidad, como en la app. */
export const usesPace = (activity: Activity) =>
  activity === "correr" || activity === "caminar" || activity === "senderismo";
