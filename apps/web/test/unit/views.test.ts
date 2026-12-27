import { describe, expect, it } from "vitest";
import { historyView } from "../../src/tracks/views.ts";

describe("Vista por defecto del historial", () => {
  it.each(["lista", "tarjetas", "calendario", "anual"] as const)(
    "Vista en la dirección: «%s» manda sobre la configurada",
    (view) => {
      expect(historyView(view, "tarjetas")).toBe(view);
      expect(historyView(view, "lista")).toBe(view);
    },
  );

  it.each(["lista", "tarjetas", "calendario"] as const)(
    "Abrir la vista configurada: sin vista en la dirección, «%s»",
    (preferred) => {
      expect(historyView(null, preferred)).toBe(preferred);
    },
  );

  it.each(["", "mosaico", "Lista", "toString"])("Vista no válida: «%s» se ignora", (asked) => {
    expect(historyView(asked, "calendario")).toBe("calendario");
  });
});
