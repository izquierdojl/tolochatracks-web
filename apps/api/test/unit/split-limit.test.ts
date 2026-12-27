import { describe, expect, it } from "vitest";
import type { Step } from "../../src/calculations/progress.ts";
import {
  countSplits,
  DISTANCE_STEPS,
  MAX_SPLITS,
  splitLimit,
  splits,
  TIME_STEPS,
  tooManyMinutes,
} from "../../src/calculations/splits.ts";

/** Un recorrido de dos puntos con la distancia y los segundos pedidos. */
const steps = (distance: number, seconds: number): Step[] =>
  [0, 1].map((i) => ({
    point: {
      lat: 0,
      lon: 0,
      time: i * seconds * 1_000_000,
      altitude: null,
      accuracy: null,
      speed: null,
      bearing: null,
      segment: 0,
    },
    distance: i * distance,
    time: i * seconds * 1_000_000,
    moving: 0,
  }));

describe("Límite de parciales", () => {
  it("Paso demasiado pequeño: 600 km a 100 m no caben y se propone 200 m", () => {
    const limit = splitLimit(steps(600_000, 36_000), { mode: "distancia", step: 100 });

    expect(limit).toEqual({ omitted: true, suggestedStep: 200 });
  });

  it("En el límite: exactamente 5.000 parciales se dan todos", () => {
    const route = steps(500_000, 36_000);
    const config = { mode: "distancia", step: 100 } as const;

    expect(splitLimit(route, config).omitted).toBe(false);
    expect(splits(route, config)).toHaveLength(MAX_SPLITS);
    // Con un tramo final más, ya no.
    expect(splitLimit(steps(500_021, 36_000), config).omitted).toBe(true);
  });

  it("Ningún paso cabe: se indica sin proponer ninguno", () => {
    const limit = splitLimit(steps(60_000_000, 36_000), { mode: "distancia", step: 100 });

    expect(limit).toEqual({ omitted: true, suggestedStep: null });
  });

  it("Demasiados minutos: a partir de 5.000 se omite la distancia por minuto", () => {
    expect(tooManyMinutes(steps(100, 5000 * 60))).toBe(false);
    expect(tooManyMinutes(steps(100, 5000 * 60 + 1))).toBe(true);
  });

  it("la cuenta coincide con los parciales que se generan", () => {
    for (const distance of [0, 19, 20, 1000, 1019.9, 1020.1, 12_345, 99_999.95]) {
      for (const seconds of [0, 9, 10, 60, 3609, 3610, 90_000]) {
        const route = steps(distance, seconds);
        for (const step of DISTANCE_STEPS) {
          const config = { mode: "distancia", step } as const;
          expect(countSplits(route, config)).toBe(splits(route, config).length);
        }
        for (const step of TIME_STEPS) {
          const config = { mode: "tiempo", step } as const;
          expect(countSplits(route, config)).toBe(splits(route, config).length);
        }
      }
    }
  });
});
