import { describe, expect, it } from "vitest";
import {
  distribution,
  type Figures,
  formatShare,
  periodBounds,
  periodTitle,
  readOverview,
  shiftPeriod,
} from "../../src/tracks/overview.ts";

const read = (query: string) => readOverview(new URLSearchParams(query), "2026-12-27");

describe("Dirección del panel", () => {
  it("por defecto: el mes de hoy, la distancia y sin filtros", () => {
    expect(read("")).toEqual({
      period: "mes",
      date: "2026-12-27",
      metric: "distancia",
      activity: undefined,
      tags: [],
    });
  });

  it("lee el periodo, la fecha, la cifra y los filtros", () => {
    expect(
      read("periodo=anual&fecha=2025-05-01&cifra=media&actividad=senderismo&etiqueta=3&etiqueta=8"),
    ).toEqual({
      period: "anual",
      date: "2025-05-01",
      metric: "media",
      activity: "senderismo",
      tags: [3, 8],
    });
  });

  it("Dirección del panel manipulada: ignora solo lo que no vale", () => {
    expect(read("actividad=volar&fecha=2026-05-01&etiqueta=3&etiqueta=x")).toMatchObject({
      activity: undefined,
      date: "2026-05-01",
      tags: [3],
    });
    for (const fecha of ["2026-02-30", "ayer", "1000-01-05", "9999-12-27"]) {
      expect(read(`fecha=${fecha}&periodo=semana`)).toMatchObject({
        date: "2026-12-27",
        period: "semana",
      });
    }
    expect(read("periodo=siglo&cifra=calorias")).toMatchObject({
      period: "mes",
      metric: "distancia",
    });
  });

  it("la media sin actividad es la distancia", () => {
    expect(read("cifra=media").metric).toBe("distancia");
    expect(read("cifra=media&actividad=volar").metric).toBe("distancia");
  });
});

describe("periodos del panel", () => {
  it("anterior y siguiente empiezan en el primer día, también entre meses y años", () => {
    expect(shiftPeriod("semana", "2026-12-31", 1)).toBe("2027-01-04");
    expect(shiftPeriod("semana", "2027-01-01", -1)).toBe("2026-12-21");
    expect(shiftPeriod("mes", "2026-01-31", -1)).toBe("2025-12-01");
    expect(shiftPeriod("mes", "2026-01-31", 1)).toBe("2026-02-01");
    expect(shiftPeriod("anual", "2026-07-19", -1)).toBe("2025-01-01");
  });

  it("no sale de las fechas que admite la API", () => {
    expect(shiftPeriod("semana", "9999-12-26", 1)).toBe("9999-12-26");
    expect(shiftPeriod("mes", "9999-12-01", 1)).toBe("9999-12-01");
    expect(shiftPeriod("anual", "1000-01-06", -1)).toBe("1000-01-06");
    expect(shiftPeriod("mes", "1000-02-01", -1)).toBe("1000-01-06");
  });

  it("los límites de cada periodo", () => {
    expect(periodBounds("mes", "2028-02-10")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(periodBounds("semana", "2027-01-03")).toEqual({ from: "2026-12-28", to: "2027-01-03" });
  });

  it.each([
    ["semana", "2026-12-23", "21–27 dic 2026"],
    ["semana", "2026-09-30", "28 sep – 4 oct 2026"],
    ["semana", "2026-12-31", "28 dic 2026 – 3 ene 2027"],
    ["mes", "2026-12-27", "Diciembre de 2026"],
    ["anual", "2026-12-27", "2026"],
  ] as const)("título de %s con %s: «%s»", (period, date, title) => {
    expect(periodTitle(period, date)).toBe(title);
  });
});

const figures = (values: Partial<Figures>): Figures => ({
  rutas: 1,
  distanciaMetros: 0,
  tiempoActivoSegundos: 0,
  desnivelPositivoMetros: 0,
  rutasSinAltitud: 0,
  velocidadMedia: null,
  ...values,
});

describe("Reparto en la página", () => {
  const items = [
    { actividad: "correr" as const, ...figures({ distanciaMetros: 1000, rutas: 3 }) },
    {
      actividad: "bicicleta" as const,
      ...figures({ distanciaMetros: 3000, desnivelPositivoMetros: null }),
    },
  ];
  const shown = (metric: Parameters<typeof distribution>[1], list = items) =>
    distribution(list, metric).map((item) => [item.actividad, formatShare(item.share)]);

  it("Comparar actividades: de mayor a menor, con su porcentaje", () => {
    expect(shown("distancia")).toEqual([
      ["bicicleta", "75 %"],
      ["correr", "25 %"],
    ]);
    expect(shown("rutas")).toEqual([
      ["correr", "75 %"],
      ["bicicleta", "25 %"],
    ]);
    // Con la media se compara la distancia.
    expect(shown("media")).toEqual(shown("distancia"));
  });

  it("sin valor queda al final y con «—»", () => {
    const list = [items[1]!, { ...items[0]!, desnivelPositivoMetros: 10 }];

    expect(shown("desnivel", list)).toEqual([
      ["correr", "100 %"],
      ["bicicleta", "—"],
    ]);
  });

  it("con un total de 0 no hay porcentajes y el orden es el de las actividades", () => {
    expect(shown("tiempo", [items[1]!, items[0]!])).toEqual([
      ["correr", "—"],
      ["bicicleta", "—"],
    ]);
  });
});
