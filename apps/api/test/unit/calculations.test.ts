import { describe, expect, it } from "vitest";
import { haversine, MovementDetector } from "../../src/calculations/movement.ts";
import { calculate, type RouteData, summarize } from "../../src/calculations/statistics.ts";
import type { Activity, TrackPoint } from "../../src/calculations/types.ts";
import { type FakePoint, lat, line, LON } from "../fixtures/tracks.ts";

const toPoint = ({ at, north, alt, prec, seg }: FakePoint): TrackPoint => ({
  lat: lat(north),
  lon: LON,
  time: Math.round(at * 1_000_000),
  altitude: alt ?? null,
  accuracy: prec ?? null,
  speed: null,
  bearing: null,
  segment: seg ?? 0,
});

function route(points: FakePoint[], activity: Activity = "correr"): RouteData {
  const converted = points.map(toPoint);
  return {
    points: converted,
    activity,
    activeTime: converted.at(-1)!.time - converted[0]!.time,
    start: converted[0]!.time,
    end: converted.at(-1)!.time,
  };
}

const byKilometer = { mode: "distancia", step: 1000 } as const;

describe("Cifras de resumen", () => {
  it("Puntos que no cuentan: imprecisos y saltos no influyen en las cifras", () => {
    const clean = line();
    const dirty = [
      ...clean.slice(0, 30),
      { at: 29.3, north: 900, prec: 41 },
      { at: 29.6, north: 5000 },
      ...clean.slice(30),
    ];

    expect(calculate(route(dirty), byKilometer)).toEqual(
      calculate(route(clean), byKilometer),
    );
  });

  it("Velocidad según la actividad: a 20 km/h se descartan al caminar y cuentan en bicicleta", () => {
    const points = line(61, 20 / 3.6);

    const walking = summarize(route(points, "caminar"));
    const cycling = summarize(route(points, "bicicleta"));

    expect(walking.distance).toBe(0);
    expect(walking.validPoints).toBe(1);
    expect(cycling.validPoints).toBe(61);
    expect(cycling.distance).toBeCloseTo((60 * 20) / 3.6, 0);
  });

  it("Pausas: el desplazamiento durante una pausa no suma distancia", () => {
    const before = line(31);
    const after = line(31, 2, 1, 600).map((p) => ({ ...p, north: p.north + 3000, seg: 1 }));

    const { distance } = summarize(route([...before, ...after]));

    // Los 3 km recorridos en la pausa no cuentan: solo lo de cada tramo.
    const apart = summarize(route(before)).distance + summarize(route(after)).distance;
    expect(distance).toBeCloseTo(apart, 6);
    expect(distance).toBeLessThan(121);
  });

  it("Sin altitud: mínima y máxima sin valor y desnivel 0", () => {
    const points = line().map(({ at, north }) => ({ at, north }));

    expect(summarize(route(points))).toMatchObject({
      minAltitude: null,
      maxAltitude: null,
      elevationGain: 0,
      elevationLoss: 0,
    });
  });

  it("Sin movimiento: devuelve las cifras sin error, con las medias sin valor o en 0", () => {
    const result = calculate(route(line(30, 0)), byKilometer);

    expect(result.summary).toMatchObject({
      distance: 0,
      averageSpeed: 0,
      overallSpeed: null,
      movingSpeed: null,
      maxSpeed: 0,
      pace: null,
    });
    expect(result.splits).toEqual([]);
    expect(result.metersPerMinute).toEqual([]);
  });
});

describe("Rutas grandes", () => {
  it("Puntos muy seguidos: 200 000 puntos separados por 1 ms se calculan a tiempo", () => {
    const points = line(200_000, 20, 0.001).map(({ at, north }) => ({ at, north }));
    const data = route(points, "otras");

    const started = performance.now();
    const result = calculate(data, { mode: "distancia", step: 100 });

    expect(performance.now() - started).toBeLessThan(5000);
    expect(result.summary.validPoints).toBe(200_000);
    expect(result.summary.distance).toBeGreaterThan(3900);
    expect(result.series.speed).toHaveLength(240);
  });

  it("la ventana grande decide lo mismo que sumando su recorrido", () => {
    // En zigzag, para que la relación entre desplazamiento y recorrido varíe.
    const points = line(400, 1, 0.05).map((p, i) =>
      toPoint({ ...p, north: p.north + (i % 100 < 50 ? i % 2 : 0) * 0.3 }),
    );
    const movement = new MovementDetector();
    movement.startSegment(points[0]!);

    points.slice(1).forEach((point, i) => {
      const window = points.slice(0, i + 2);
      let travelled = 0;
      for (let j = 1; j < window.length; j++) travelled += haversine(window[j - 1]!, window[j]!);
      const net = haversine(window[0]!, point);
      expect(movement.add(point), `punto ${i + 1}`).toBe(net >= 2.5 && net / travelled >= 0.6);
    });
  });
});
