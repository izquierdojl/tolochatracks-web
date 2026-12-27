import { describe, expect, it } from "vitest";
import {
  formatDateTime,
  formatDistance,
  formatDistanceShort,
  formatDuration,
  formatElevation,
  formatKilometers,
  formatMeters,
  formatMetersShort,
  formatMonthGroup,
  formatPace,
  formatPaceShort,
  formatSpeed,
  formatSpeedShort,
  formatTime,
  splitLabel,
  stepLabel,
} from "../../src/tracks/format.ts";

describe("Formatos como los de la app", () => {
  it.each([
    [0, "0 m"],
    [999.4, "999 m"],
    [1000, "1,00 km"],
    [8421.5, "8,42 km"],
    [-1, "—"],
    [Number.NaN, "—"],
  ])("distancia %d", (meters, text) => {
    expect(formatDistance(meters)).toBe(text);
  });

  it.each([
    [0, "00:00"],
    [59.999, "00:59"],
    [754, "12:34"],
    [3600, "1:00:00"],
    [7260, "2:01:00"],
    [360_000, "100:00:00"],
  ])("duración %d", (seconds, text) => {
    expect(formatDuration(seconds)).toBe(text);
  });

  it("fecha y hora en la zona horaria de la cuenta", () => {
    const instant = "2026-05-01T22:05:00.000Z";

    expect(formatDateTime(instant, "Europe/Madrid")).toBe("2 may 2026 · 00:05");
    expect(formatDateTime(instant, "America/Mexico_City")).toBe("1 may 2026 · 16:05");
    expect(formatDateTime("2026-01-09T08:00:00.000Z", "UTC")).toBe("9 ene 2026 · 08:00");
  });

  it.each([
    [999.4, "999 m"],
    [1000, "1,0 km"],
    [8451, "8,5 km"],
    [-1, "—"],
  ])("distancia corta %d", (meters, text) => {
    expect(formatDistanceShort(meters)).toBe(text);
  });

  it.each([
    [0, "0"],
    [49.9, "<0,1"],
    [50, "0,1"],
    [354, "0,4"],
    [1800, "1,8"],
    [Number.NaN, "—"],
  ])("en el calendario estrecho, %s metros van en kilómetros y sin unidad", (meters, text) => {
    expect(formatKilometers(meters)).toBe(text);
  });

  it.each([
    [2, "8:20"],
    [1000 / 359.9996, "6:00"],
    [1000 / 19_999, "333:19"],
    [0.05, "—"],
    [0.001, "—"],
    [null, "—"],
    [Number.POSITIVE_INFINITY, "—"],
  ])("ritmo a %d m/s", (speed, text) => {
    expect(formatPaceShort(speed)).toBe(text);
    expect(formatPace(speed)).toBe(text === "—" ? text : `${text} /km`);
  });

  it.each([
    [0, "0,0"],
    [2, "7,2"],
    [-1, "—"],
    [null, "—"],
  ])("velocidad %d m/s", (speed, text) => {
    expect(formatSpeedShort(speed)).toBe(text);
    expect(formatSpeed(speed)).toBe(text === "—" ? text : `${text} km/h`);
  });

  it("desnivel y altitud", () => {
    expect(formatElevation(123.6)).toBe("124 m");
    expect(formatElevation(Number.NaN)).toBe("—");
    expect(formatMeters(505.2)).toBe("505 m");
    expect(formatMetersShort(505.2)).toBe("505");
    expect(formatMeters(null)).toBe("—");
    expect(formatMetersShort(null)).toBe("—");
  });

  it.each([
    ["distancia", 1000, 3, "Km 3"],
    ["distancia", 5000, 2, "Km 10"],
    ["distancia", 200, 3, "600 m"],
    ["distancia", 500, 3, "Km 1,5"],
    ["tiempo", 300, 1, "5 min"],
    ["tiempo", 1800, 2, "1 h"],
    ["tiempo", 2700, 2, "1 h 30"],
  ] as const)("parcial por %s de %d, número %d", (mode, step, number, text) => {
    expect(splitLabel({ mode, step }, number)).toBe(text);
    expect(splitLabel({ mode, step }, number, false)).toBe("Final");
  });

  it("los pasos que se ofrecen", () => {
    const labels = (mode: "distancia" | "tiempo", steps: number[]) =>
      steps.map((step) => stepLabel({ mode, step }));

    expect(labels("distancia", [100, 500, 1000, 10_000])).toEqual([
      "100 m",
      "500 m",
      "1 km",
      "10 km",
    ]);
    expect(labels("tiempo", [60, 2700, 3600])).toEqual(["1 min", "45 min", "1 h"]);
  });

  it("hora y mes en la zona horaria de la cuenta", () => {
    const instant = "2026-04-30T22:30:00.000Z";

    expect(formatTime(instant, "Europe/Madrid")).toBe("00:30");
    expect(formatMonthGroup(instant, "Europe/Madrid")).toBe("May 2026");
    expect(formatMonthGroup(instant, "UTC")).toBe("Abr 2026");
  });
});
