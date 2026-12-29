import { ACTIVITY_LABELS, type Activity } from "../tracks/activities.ts";

export function activityNames(activities: readonly Activity[]): string {
  if (!activities.length) return "Ninguna";
  return activities.map((activity) => ACTIVITY_LABELS[activity]).join(", ");
}

export const accessoryCount = (count: number) =>
  `${count} ${count === 1 ? "accesorio" : "accesorios"}`;
