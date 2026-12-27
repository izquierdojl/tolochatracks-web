// Las etiquetas que se van eligiendo. La API es quien las normaliza y valida.

const clean = (name: string) => name.normalize("NFC").replace(/\s+/g, " ").trim();

/** Mayúsculas aparte, como decide la API; los acentos sí distinguen. */
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * Añade lo escrito, que puede llevar varias separadas por comas. Una que ya
 * existe se escribe como está guardada.
 */
export function addTags(
  chosen: readonly string[],
  typed: string,
  existing: readonly string[] = [],
): string[] {
  const next = [...chosen];
  for (const part of typed.split(",")) {
    const name = clean(part);
    if (!name || next.some((other) => same(other, name))) continue;
    next.push(existing.find((other) => same(other, name)) ?? name);
  }
  return next;
}
