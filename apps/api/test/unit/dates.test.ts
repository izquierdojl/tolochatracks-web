import { describe, expect, it } from "vitest";
import { dayRange, localDate, monthRange } from "../../src/tracks/dates.ts";

const iso = (date: Date | undefined) => date?.toISOString();
const hours = ({ since, before }: ReturnType<typeof dayRange>) =>
  (before!.getTime() - since!.getTime()) / 3_600_000;

describe("Filtros", () => {
  it("Medianoche en la zona de la cuenta: las 23:30 UTC del 30 de abril son del 1 de mayo", () => {
    const start = new Date("2026-04-30T23:30:00.000Z");
    const { since, before } = dayRange("2026-05-01", "2026-05-01", "Europe/Madrid");

    expect(localDate(start, "Europe/Madrid")).toBe("2026-05-01");
    expect(start >= since! && start < before!).toBe(true);
    expect(iso(since)).toBe("2026-04-30T22:00:00.000Z");
    expect(localDate(start, "UTC")).toBe("2026-04-30");
  });

  it.each([
    ["Europe/Madrid", "2026-03-29", 23, "2026-03-28T23:00:00.000Z"],
    ["Europe/Madrid", "2026-10-25", 25, "2026-10-24T22:00:00.000Z"],
    // Ese día no hay medianoche: empieza a la 1:00.
    ["America/Santiago", "2026-09-06", 23, "2026-09-06T04:00:00.000Z"],
  ])("Cambio de hora: en %s el %s dura %d horas", (zone, date, length, first) => {
    const range = dayRange(date, date, zone);

    expect(hours(range)).toBe(length);
    expect(iso(range.since)).toBe(first);
    expect(localDate(range.since!, zone)).toBe(date);
    expect(localDate(new Date(range.before!.getTime() - 1), zone)).toBe(date);
  });

  it("los extremos son opcionales y no salen de lo que admite la base de datos", () => {
    expect(dayRange(undefined, undefined, "UTC")).toEqual({});
    expect(iso(dayRange(undefined, "9999-12-31", "UTC").before)).toBe("9999-12-31T23:59:59.999Z");
    expect(iso(dayRange("1000-01-01", undefined, "Asia/Tokyo").since)).toBe(
      "1000-01-01T00:00:00.000Z",
    );
    expect(iso(monthRange("2026-12", "UTC").before)).toBe("2027-01-01T00:00:00.000Z");
  });
});
