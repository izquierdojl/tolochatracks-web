import { describe, expect, it } from "vitest";
import { safeReturn } from "../../src/auth/returnTo.ts";

const origin = "https://rutas.example.org";

describe("Páginas privadas", () => {
  it.each([
    "https://otro.example/ruta",
    "//otro.example",
    "/\\otro.example",
    "/.//otro.example",
    "javascript:alert(1)",
  ])("Destino externo: %s lleva al panel", (value) => {
    expect(safeReturn(value, origin)).toBe("/");
  });

  it("conserva las direcciones de la propia web", () => {
    expect(safeReturn("/configuracion?a=1#b", origin)).toBe("/configuracion?a=1#b");
    expect(safeReturn(`${origin}/configuracion`, origin)).toBe("/configuracion");
    expect(safeReturn(null, origin)).toBe("/");
    expect(safeReturn("/acceso", origin)).toBe("/");
    expect(safeReturn("/?periodo=anual", origin)).toBe("/?periodo=anual");
  });
});
