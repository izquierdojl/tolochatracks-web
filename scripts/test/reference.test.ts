import { describe, expect, it } from "vitest";
import { referenceRoutes } from "../reference/routes.ts";

describe("Rutas ficticias de referencia", () => {
  it("dos ejecuciones dan el mismo resultado", () => {
    expect(referenceRoutes()).toEqual(referenceRoutes());
  });

  it("no repiten horas, porque la ordenación de Dart no es estable", () => {
    for (const [name, route] of Object.entries(referenceRoutes())) {
      const times = new Set(route.puntos.map((point) => point.t));
      expect(times.size, name).toBe(route.puntos.length);
    }
  });
});
