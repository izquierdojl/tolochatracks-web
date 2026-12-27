const graphemes = new Intl.Segmenter("es", { granularity: "grapheme" });

/** La primera letra de las dos primeras palabras, sin partir un emoji. */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => [...graphemes.segment(word)][0]!.segment.toLocaleUpperCase("es"))
    .join("");
}
