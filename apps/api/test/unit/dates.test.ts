import { describe, expect, it } from "vitest";
import { dayRange, localDate, monthRange, periodDays } from "../../src/tracks/dates.ts";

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

describe("Estadísticas de un periodo", () => {
  it("Semana entre dos años: de lunes a domingo, con siete tramos", () => {
    const week = periodDays("semana", "2026-12-31");

    expect(week.from).toBe("2026-12-28");
    expect(week.to).toBe("2027-01-03");
    expect(week.parts).toHaveLength(7);
    expect(periodDays("semana", "2026-12-28")).toEqual(week);
    expect(periodDays("semana", "2027-01-03")).toEqual(week);
  });

  it("Mes por días: febrero bisiesto tiene 29 tramos en orden", () => {
    const month = periodDays("mes", "2028-02-15");

    expect([month.from, month.to]).toEqual(["2028-02-01", "2028-02-29"]);
    expect(month.parts).toHaveLength(29);
    expect(month.parts[28]).toBe("2028-02-29");
    expect([...month.parts].sort()).toEqual(month.parts);
  });

  it("Año por meses: doce tramos con el día 1 de cada mes", () => {
    const year = periodDays("anual", "2026-07-19");

    expect([year.from, year.to]).toEqual(["2026-01-01", "2026-12-31"]);
    expect(year.parts).toHaveLength(12);
    expect(year.parts[4]).toBe("2026-05-01");
  });

  it.each([
    ["2026-03-29", 167],
    ["2026-10-25", 169],
  ])("la semana con el cambio de hora del %s dura %d horas", (date, length) => {
    const week = periodDays("semana", date);

    expect(hours(dayRange(week.from, week.to, "Europe/Madrid"))).toBe(length);
  });

  it("las fechas límite caben en la base de datos", () => {
    expect(periodDays("semana", "1000-01-06").from).toBe("1000-01-06");
    expect(periodDays("semana", "9999-12-26").to).toBe("9999-12-26");
    expect(periodDays("anual", "1000-01-06").from).toBe("1000-01-01");
    expect(periodDays("mes", "9999-12-26").to).toBe("9999-12-31");
    const last = periodDays("anual", "9999-12-26");
    expect(iso(dayRange(last.from, last.to, "UTC").before)).toBe("9999-12-31T23:59:59.999Z");
  });
});
