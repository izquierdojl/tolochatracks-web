import { describe, expect, it } from "vitest";
import type { Activity } from "../../src/calculations/types.ts";
import { periodDays } from "../../src/tracks/dates.ts";
import { type OverviewRow, summarize } from "../../src/tracks/overview.ts";

const row = (values: Partial<OverviewRow> = {}): OverviewRow => ({
  actividad: "bicicleta",
  inicio: new Date("2026-05-02T08:00:00Z"),
  distancia: 10_000,
  tiempo_activo_ms: 3_600_000,
  desnivel_positivo: 100,
  altitud_minima: 400,
  ...values,
});

const month = (rows: OverviewRow[], activity?: Activity) =>
  summarize(rows, {
    activity,
    period: "mes",
    parts: periodDays("mes", "2026-05-01").parts,
    timeZone: "Europe/Madrid",
  });

const flat = { altitud_minima: null, desnivel_positivo: 0 };

describe("Velocidad media del panel", () => {
  const two = [row(), row({ distancia: 30_000, tiempo_activo_ms: 7_200_000 })];

  it("Media de varias rutas: distancia sumada entre tiempo sumado", () => {
    const { totales, actividades } = month(two, "bicicleta");

    expect(totales.velocidadMedia).toBeCloseTo(40_000 / (3 * 3600), 10);
    expect(totales.velocidadMedia).not.toBeCloseTo((10_000 / 3600 + 30_000 / 7200) / 2, 2);
    expect(actividades[0]!.velocidadMedia).toBe(totales.velocidadMedia);
  });

  it("Media sin elegir actividad: solo la tiene cada actividad del reparto", () => {
    const { totales, tramos, actividades } = month([...two, row({ actividad: "correr" })]);

    expect(totales.velocidadMedia).toBeNull();
    expect(tramos.every((part) => part.velocidadMedia === null)).toBe(true);
    expect(actividades.map((a) => a.actividad)).toEqual(["correr", "bicicleta"]);
    expect(actividades.every((a) => a.velocidadMedia! > 0)).toBe(true);
  });

  it("Tramo sin rutas: la media queda sin valor, no a 0", () => {
    const { tramos } = month(two, "bicicleta");

    expect(tramos[0]).toMatchObject({ desde: "2026-05-01", rutas: 0, velocidadMedia: null });
    expect(tramos[1]!.velocidadMedia).toBeGreaterThan(0);
  });

  it("sin tiempo activo no hay media", () => {
    const { totales } = month([row({ tiempo_activo_ms: 0 })], "bicicleta");

    expect(totales.velocidadMedia).toBeNull();
  });
});

describe("Rutas sin altitud", () => {
  it("Algunas sin altitud: suma las otras dos e indica que falta una", () => {
    const { totales } = month([row(), row(), row(flat)]);

    expect(totales).toMatchObject({
      rutas: 3,
      desnivelPositivoMetros: 200,
      rutasSinAltitud: 1,
    });
  });

  it("Ninguna con altitud: el desnivel queda sin valor", () => {
    const { totales, actividades, tramos } = month([row(flat), row(flat)]);

    expect(totales).toMatchObject({ desnivelPositivoMetros: null, rutasSinAltitud: 2 });
    expect(actividades[0]!.desnivelPositivoMetros).toBeNull();
    expect(tramos[1]!.desnivelPositivoMetros).toBeNull();
    // Un tramo sin rutas no es un tramo sin altitud.
    expect(tramos[0]!.desnivelPositivoMetros).toBe(0);
  });

  it("Ruta llana con altitud: el desnivel es 0 y no falta ninguna", () => {
    const { totales } = month([row({ desnivel_positivo: 0 })]);

    expect(totales).toMatchObject({ desnivelPositivoMetros: 0, rutasSinAltitud: 0 });
  });

  it("sin rutas el desnivel es 0", () => {
    expect(month([]).totales).toMatchObject({ rutas: 0, desnivelPositivoMetros: 0 });
  });
});
