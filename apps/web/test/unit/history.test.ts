import { afterEach, describe, expect, it, vi } from "vitest";
import { ACTIVITIES, ACTIVITY_LABELS, usesPace } from "../../src/tracks/activities.ts";
import {
  addMonths,
  addYears,
  isDate,
  longDate,
  monthGrid,
  monthName,
  monthToOpen,
  thisMonth,
  thisYear,
} from "../../src/tracks/dates.ts";
import { apiFilters, hasFilters, readFilters, withParams } from "../../src/tracks/filters.ts";
import {
  MAP_KEY,
  readMapProvider,
  readSplitConfig,
  saveMapProvider,
  saveSplitConfig,
  SPLITS_KEY,
} from "../../src/tracks/preferences.ts";

const filters = (query: string) => readFilters(new URLSearchParams(query));

describe("Actividades como las de la app", () => {
  it("nombres, y ritmo o velocidad", () => {
    expect(ACTIVITIES.map((activity) => ACTIVITY_LABELS[activity])).toEqual([
      "Correr",
      "Caminar",
      "Senderismo",
      "Bicicleta",
      "Otras",
    ]);
    expect(ACTIVITIES.filter(usesPace)).toEqual(["correr", "caminar", "senderismo"]);
  });
});

describe("Filtros en la dirección", () => {
  it("se leen y se piden a la API", () => {
    const read = filters("actividad=correr&desde=2026-05-01&hasta=2026-05-31&vista=calendario");

    expect(apiFilters(read)).toEqual({
      actividad: "correr",
      desde: "2026-05-01",
      hasta: "2026-05-31",
    });
    expect(hasFilters(read)).toBe(true);
    expect(hasFilters(filters("vista=calendario&mes=2026-05"))).toBe(false);
  });

  it.each([
    "actividad=volar",
    "desde=2026-02-30",
    "desde=2026-13-01",
    "hasta=ayer",
    "hasta=0999-01-01",
    "actividad=&desde=&hasta=",
  ])("Dirección manipulada: %s se ignora", (query) => {
    expect(apiFilters(filters(query))).toEqual({});
  });

  it("una fecha final anterior a la inicial no se aplica", () => {
    const read = filters("desde=2026-05-02&hasta=2026-05-01");

    expect(read.inverted).toBe(true);
    expect(read.to).toBe("2026-05-01");
    expect(apiFilters(read)).toEqual({ desde: "2026-05-02" });
  });

  it("escribe los cambios, quita lo vacío y conserva el resto", () => {
    const params = new URLSearchParams("actividad=correr&desde=2026-05-01&vista=calendario");

    const next = withParams(params, { actividad: "", hasta: "2026-06-01", mes: undefined });

    expect(next.toString()).toBe("desde=2026-05-01&vista=calendario&hasta=2026-06-01");
    expect(params.get("actividad")).toBe("correr");
  });

  it("«Este mes» y «Este año» en la zona horaria de la cuenta", () => {
    const now = new Date("2025-12-31T23:30:00.000Z");

    expect(thisMonth(now, "Europe/Madrid")).toEqual({ from: "2026-01-01", to: "2026-01-31" });
    expect(thisYear(now, "Europe/Madrid")).toEqual({ from: "2026-01-01", to: "2026-12-31" });
    expect(thisMonth(now, "America/Mexico_City")).toEqual({ from: "2025-12-01", to: "2025-12-31" });
    expect(thisMonth(new Date("2028-02-10T12:00:00Z"), "UTC").to).toBe("2028-02-29");
  });
});

describe("Fechas del calendario", () => {
  it("la cuadrícula va de lunes a domingo", () => {
    const weeks = monthGrid("2026-05");

    expect(weeks).toHaveLength(5);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    // El 1 de mayo de 2026 es viernes.
    expect(weeks[0]).toEqual([null, null, null, null, "2026-05-01", "2026-05-02", "2026-05-03"]);
    expect(weeks.flat().filter(Boolean)).toHaveLength(31);
    expect(monthGrid("2027-02")).toHaveLength(4);
  });

  it("cambia de mes y de año, sin salir de las fechas válidas", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonths("1000-01", -1)).toBe("1000-01");
    expect(addMonths("9999-12", 1)).toBe("9999-12");
  });

  it("nombres en español", () => {
    expect(monthName("2026-05")).toBe("Mayo de 2026");
    expect(longDate("2026-05-02")).toBe("2 de mayo de 2026");
    expect(isDate("2028-02-29")).toBe(true);
    expect(isDate("2026-02-29")).toBe(false);
  });
});

describe("Preferencias del navegador", () => {
  afterEach(() => vi.unstubAllGlobals());

  const storage = (initial: Record<string, string> = {}) => {
    const values = new Map(Object.entries(initial));
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => void values.set(key, value),
      },
    });
  };

  it("empieza con OpenStreetMap y parciales de 1 km, y recuerda la elección", () => {
    storage();
    expect(readMapProvider()).toBe("osm");
    expect(readSplitConfig()).toEqual({ mode: "distancia", step: 1000 });

    saveMapProvider("ninguno");
    saveSplitConfig({ mode: "tiempo", step: 600 });

    expect(readMapProvider()).toBe("ninguno");
    expect(readSplitConfig()).toEqual({ mode: "tiempo", step: 600 });
  });

  it.each(["", "tiempo:100", "altura:100", "distancia"])(
    "un valor desconocido (%s) equivale al inicial",
    (stored) => {
      storage({ [MAP_KEY]: stored, [SPLITS_KEY]: stored });

      expect(readMapProvider()).toBe("osm");
      expect(readSplitConfig()).toEqual({ mode: "distancia", step: 1000 });
    },
  );

  it("sin almacenamiento no falla", () => {
    vi.stubGlobal("window", {
      get localStorage(): never {
        throw new Error("bloqueado");
      },
    });

    expect(() => saveMapProvider("topo")).not.toThrow();
    expect(readMapProvider()).toBe("osm");
  });
});

describe("Calendario anual en la página", () => {
  it("«Mes» abre el mes que se estaba viendo si es de ese año", () => {
    expect(monthToOpen("2026-03", "2026", ["2026-05-02"])).toBe("2026-03");
  });

  it("si no, el último mes con rutas o, sin ellas, enero", () => {
    expect(monthToOpen("2025-03", "2026", ["2026-09-01", "2026-05-02"])).toBe("2026-09");
    expect(monthToOpen(null, "2026", ["2026-05-02"])).toBe("2026-05");
    expect(monthToOpen("ayer", "2026", [])).toBe("2026-01");
  });

  it("los años no salen de los de cuatro cifras", () => {
    expect(addYears("2026", -1)).toBe("2025");
    expect(addYears("1000", -1)).toBe("1000");
    expect(addYears("9999", 1)).toBe("9999");
  });
});
