const DAY_MS = 24 * 60 * 60 * 1000;

/** Los días empezados que le quedan a una ruta en la papelera. */
export function daysLeft(expiresAt: string, now: number): string {
  const days = Math.max(1, Math.ceil((Date.parse(expiresAt) - now) / DAY_MS));
  return days === 1 ? "Queda 1 día" : `Quedan ${days} días`;
}
