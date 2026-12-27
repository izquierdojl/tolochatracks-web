import { describe, expect, it } from "vitest";
import { formatDateTime, formatDistance, formatDuration } from "../../src/import/format.ts";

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
});
