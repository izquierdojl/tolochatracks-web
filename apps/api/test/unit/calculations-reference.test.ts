// Compara con las cifras que obtiene el código Dart de la app (docs/desarrollo.md).
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DISTANCE_STEPS, type SplitConfig, TIME_STEPS } from "../../src/calculations/splits.ts";
import { calculate } from "../../src/calculations/statistics.ts";
import { parseFile } from "../../src/imports/file.ts";

const folder = new URL("../fixtures/reference/", import.meta.url);
const read = (name: string) => readFileSync(new URL(name, folder));
const names = readdirSync(folder)
  .filter((file) => file.endsWith(".input.json"))
  .map((file) => file.replace(".input.json", ""));

interface Expected {
  resumen: Record<string, number | null>;
  porMinuto: number[];
  series: Record<string, [number, number][]>;
  parciales: Record<
    string,
    {
      numero: number;
      distanciaMetros: number;
      duracionMicros: number;
      velocidadMedia: number;
      altitudMedia: number | null;
      completo: boolean;
      destacado: "ninguno" | "masRapido" | "masLento";
    }[]
  >;
}

function load(name: string) {
  const [parsed] = parseFile(read(`${name}.input.json`)).routes;
  const route = parsed!.route!;
  return {
    data: route,
    expected: JSON.parse(read(`${name}.expected.json`).toString()) as Expected,
  };
}

const configs: [string, SplitConfig][] = [
  ...DISTANCE_STEPS.map(
    (step): [string, SplitConfig] => [`distancia-${step}`, { mode: "distancia", step }],
  ),
  ...TIME_STEPS.map((step): [string, SplitConfig] => [`tiempo-${step}`, { mode: "tiempo", step }]),
];

/** Los enteros, idénticos; los decimales, a una parte entre mil millones. */
function same(actual: number | null, expected: number | null, what: string) {
  if (actual === null || expected === null || Number.isInteger(expected)) {
    if (actual === expected) return;
  }
  const tolerance = 1e-9 * Math.max(1, Math.abs(expected ?? 0));
  if (actual !== null && expected !== null && Math.abs(actual - expected) <= tolerance) return;
  expect.fail(`${what}: ${actual} en la web, ${expected} en la app`);
}

describe("Mismas cifras que la app", () => {
  it("cubre las rutas de referencia", () => {
    expect(names.length).toBeGreaterThanOrEqual(16);
  });

  it.each(names)("Comparación con la app: %s", (name) => {
    const { data, expected } = load(name);
    const result = calculate(data, { mode: "distancia", step: 1000 });
    const s = result.summary;
    const summary: Record<string, number | null> = {
      distanciaMetros: s.distance,
      tiempoActivoMs: s.activeTimeMs,
      tiempoTotalMs: s.totalTimeMs,
      velocidadMedia: s.averageSpeed,
      velocidadMediaTotal: s.overallSpeed,
      velocidadMediaMovimiento: s.movingSpeed,
      velocidadMaxima: s.maxSpeed,
      ritmoMedioMs: s.pace === null ? null : Math.round(s.pace * 1000),
      desnivelPositivo: s.elevationGain,
      desnivelNegativo: s.elevationLoss,
      altitudMinima: s.minAltitude,
      altitudMaxima: s.maxAltitude,
      puntosValidos: s.validPoints,
    };
    for (const [field, value] of Object.entries(expected.resumen)) {
      same(summary[field]!, value, field);
    }

    expect(result.metersPerMinute).toHaveLength(expected.porMinuto.length);
    expected.porMinuto.forEach((meters, i) =>
      same(result.metersPerMinute[i]!, meters, `porMinuto ${i}`),
    );

    // La app da las series en kilómetros, minutos y km/h.
    const km = 1000;
    const minute = 60;
    const kmh = 1 / 3.6;
    const series = [
      ["distancia", result.series.distance, minute, km],
      ["velocidad", result.series.speed, km, kmh],
      ["velocidadTiempo", result.series.speedByTime, minute, kmh],
      ["altitud", result.series.altitude, km, 1],
      ["altitudTiempo", result.series.altitudeByTime, minute, 1],
    ] as const;
    for (const [field, samples, xUnit, yUnit] of series) {
      const reference = expected.series[field]!;
      expect(samples, field).toHaveLength(reference.length);
      reference.forEach(([x, y], i) => {
        same(samples[i]!.x, x * xUnit, `${field} ${i} x`);
        same(samples[i]!.y, y * yUnit, `${field} ${i} y`);
      });
    }
  });

  it.each(names)("Todos los parciales: %s", (name) => {
    const { data, expected } = load(name);
    for (const [key, config] of configs) {
      const { splits } = calculate(data, config);
      const reference = expected.parciales[key]!;
      expect(splits, key).toHaveLength(reference.length);
      reference.forEach((split, i) => {
        const actual = splits[i]!;
        const what = `${key} tramo ${split.numero}`;
        expect(
          [actual.number, actual.duration, actual.complete, actual.highlight ?? "ninguno"],
          what,
        ).toEqual([split.numero, split.duracionMicros, split.completo, split.destacado]);
        same(actual.distance, split.distanciaMetros, what);
        same(actual.speed, split.velocidadMedia, what);
        same(actual.altitude, split.altitudMedia, what);
      });
    }
  });
});
