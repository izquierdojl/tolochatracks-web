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
  ])("Destino externo: %s lleva al historial", (value) => {
    expect(safeReturn(value, origin)).toBe("/rutas");
  });

  it("conserva las direcciones de la propia web", () => {
    expect(safeReturn("/cuenta?a=1#b", origin)).toBe("/cuenta?a=1#b");
    expect(safeReturn(`${origin}/cuenta`, origin)).toBe("/cuenta");
    expect(safeReturn(null, origin)).toBe("/rutas");
    expect(safeReturn("/acceso", origin)).toBe("/rutas");
    expect(safeReturn("/", origin)).toBe("/");
  });
});
