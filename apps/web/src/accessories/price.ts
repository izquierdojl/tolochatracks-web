// Precios en céntimos: se leen con coma o punto y se muestran en euros.
export const MAX_PRICE_CENTIMOS = 10_000_000;

/** «129,95» o «129.95» → 12995. Nulo si no es un precio válido. */
export function parsePrice(text: string): number | null {
  const value = text.trim().replace(/\s+/g, "");
  const match = /^(\d{1,6})(?:[.,](\d{1,2}))?$/.exec(value);
  if (!match) return null;
  const whole = Number(match[1]);
  const fraction = Number((match[2] ?? "").padEnd(2, "0"));
  const cents = whole * 100 + fraction;
  return cents <= MAX_PRICE_CENTIMOS ? cents : null;
}

const euros = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });

export const formatPrice = (cents: number): string => euros.format(cents / 100);

export const formatCost = (cents: number | null): string =>
  cents === null ? "—" : formatPrice(cents);

/** Para rellenar el campo al editar. */
export const priceInput = (cents: number): string => (cents / 100).toFixed(2).replace(".", ",");
