import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../../src/theme/theme.css", import.meta.url), "utf8");

function variables(theme: "light" | "dark"): Map<string, string> {
  const block = css.match(new RegExp(`:root\\[data-theme="${theme}"\\] \\{([^}]*)\\}`))?.[1] ?? "";
  return new Map(
    [...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6});/g)].map((m) => [m[1]!, m[2]!]),
  );
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const c = parseInt(hex.slice(start, start + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (high + 0.05) / (low + 0.05);
}

// Todas las combinaciones de texto normal que usa la interfaz.
const pairs = [
  ["foreground", "surface"],
  ["foreground", "surface-raised"],
  ["muted", "surface"],
  ["muted", "surface-raised"],
  ["brand", "surface"],
  ["brand", "surface-raised"],
  ["on-brand", "brand"],
] as const;

describe("Accesibilidad básica", () => {
  it.each(["light", "dark"] as const)(
    "Contraste: el texto normal del tema %s alcanza 4,5:1",
    (theme) => {
      const colors = variables(theme);
      for (const [text, background] of pairs) {
        const ratio = contrast(colors.get(text)!, colors.get(background)!);
        expect(ratio, `${text} sobre ${background}`).toBeGreaterThanOrEqual(4.5);
      }
    },
  );
});
