// Miniatura y trazado simplificado.
import { describe, expect, it } from "vitest";
import { haversine } from "../../src/calculations/movement.ts";
import type { TrackPoint } from "../../src/calculations/types.ts";
import { MAX_PATH_POINTS, simplifiedPath } from "../../src/tracks/path.ts";
import { thumbnail } from "../../src/tracks/thumbnail.ts";

const point = (lat: number, lon: number, segment = 0): TrackPoint => ({
  lat,
  lon,
  time: 0,
  altitude: null,
  accuracy: null,
  speed: null,
  bearing: null,
  segment,
});

describe("Miniatura", () => {
  it("Miniatura de una ruta: como máximo 201 puntos, centrada y con sus proporciones", () => {
    // 2 grados al este y 1 al norte, en el ecuador: el doble de ancho que de alto.
    const points = Array.from({ length: 1000 }, (_, i) => point(i / 999, (2 * i) / 999));

    const shape = thumbnail(points)!;

    expect(shape.length / 2).toBeLessThanOrEqual(201);
    expect(shape.slice(0, 2)).toEqual([0, 750]);
    expect(shape.slice(-2)).toEqual([1000, 250]);
    expect(shape.every((v) => Number.isInteger(v) && v >= 0 && v <= 1000)).toBe(true);
  });

  it("Ruta sin forma: sin desplazamiento o con un solo punto, no hay miniatura", () => {
    expect(thumbnail([point(41, -1), point(41, -1), point(41, -1)])).toBeNull();
    expect(thumbnail([point(41, -1)])).toBeNull();
    expect(thumbnail([])).toBeNull();
  });
});

describe("Consulta del trazado", () => {
  const count = (path: ReturnType<typeof simplifiedPath>) =>
    path.tramos.reduce((total, tramo) => total + tramo.length, 0);

  it("Trazado fiel: ningún punto queda a más de 2 metros de uno del trazado", () => {
    // Un punto cada 0,6 m, haciendo eses.
    const points = Array.from({ length: 5000 }, (_, i) =>
      point(41 + i * 0.000005, -1 + Math.sin(i / 30) * 0.0001),
    );

    const path = simplifiedPath(points);

    expect(count(path)).toBeLessThan(points.length / 2);
    const drawn = path.tramos[0]!.map(([lat, lon]) => ({ lat, lon }));
    let next = 0;
    for (const original of points) {
      const distance = (i: number) => haversine(original, drawn[i]!);
      while (next < drawn.length - 1 && distance(next + 1) <= distance(next)) next++;
      const near = Math.min(distance(next), next ? distance(next - 1) : Infinity);
      // El redondeo a 6 decimales añade unos centímetros.
      expect(near).toBeLessThanOrEqual(2.2);
    }
  });

  it.each([
    ["un punto por tramo", 1],
    ["dos puntos por tramo", 2],
    ["un solo tramo", Infinity],
  ])("Trazado enorme: como máximo 20.000 puntos con %s", (_name, size) => {
    const points = Array.from({ length: 300_000 }, (_, i) =>
      point(-60 + i * 0.0003, (i % 2) * 0.001, size === Infinity ? 0 : Math.floor(i / size)),
    );

    const path = simplifiedPath(points);

    expect(count(path)).toBeLessThanOrEqual(MAX_PATH_POINTS);
    expect(path.inicio).toEqual([-60, 0]);
    expect(path.fin).not.toBeNull();
  });

  it("sin puntos que cuenten no hay trazado ni extremos", () => {
    expect(simplifiedPath([])).toEqual({ tramos: [], inicio: null, fin: null });
  });
});
