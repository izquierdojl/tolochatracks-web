import { describe, expect, it } from "vitest";
import {
  localDay,
  recalculateSelection,
  type DefaultAccessory,
  type SelectedAccessory,
} from "../../src/accessories/defaults.ts";
import { formatCost, formatPrice, parsePrice, priceInput } from "../../src/accessories/price.ts";

describe("Precio en euros", () => {
  it("admite coma o punto y dos decimales como máximo", () => {
    expect(parsePrice("129,95")).toBe(12995);
    expect(parsePrice("129.95")).toBe(12995);
    expect(parsePrice(" 129,9 ")).toBe(12990);
    expect(parsePrice("0")).toBe(0);
    expect(parsePrice("100000")).toBe(10_000_000);
    for (const invalid of ["", "129,995", "-1", "100000,01", "abc", "12,3,4"]) {
      expect(parsePrice(invalid), invalid).toBeNull();
    }
  });

  it("muestra los importes en euros y los costes sin valor con un guion", () => {
    expect(formatPrice(12995).replace(/\u00a0/g, " ")).toBe("129,95 €");
    expect(formatCost(null)).toBe("—");
    expect(formatCost(300).replace(/\u00a0/g, " ")).toBe("3,00 €");
    expect(priceInput(12995)).toBe("129,95");
  });
});

describe("Recalcular accesorios al cambiar la actividad", () => {
  const boots: DefaultAccessory = {
    id: 1,
    modelo: "Botas",
    actividades: ["caminar"],
    retirado: null,
    adquirido: "2026-01-01",
  };
  const watch: DefaultAccessory = {
    id: 2,
    modelo: "Reloj",
    actividades: [],
    retirado: null,
    adquirido: "2026-01-01",
  };
  const shoes: DefaultAccessory = {
    id: 3,
    modelo: "Zapatillas",
    actividades: ["correr"],
    retirado: null,
    adquirido: "2026-01-01",
  };
  const retired: DefaultAccessory = {
    id: 4,
    modelo: "Retiradas",
    actividades: ["correr"],
    retirado: "2026-02-01",
    adquirido: "2026-01-01",
  };
  const future: DefaultAccessory = {
    id: 5,
    modelo: "Futuras",
    actividades: ["correr"],
    retirado: null,
    adquirido: "2026-06-01",
  };
  const available = [boots, watch, shoes, retired, future];
  const selected: SelectedAccessory[] = [
    { id: 1, modelo: "Botas", automatico: true },
    { id: 2, modelo: "Reloj", automatico: false },
  ];

  it("quita los automáticos, conserva los manuales y añade los de la nueva actividad", () => {
    expect(recalculateSelection(selected, available, "correr", "2026-05-01")).toEqual({
      selection: [
        { id: 2, modelo: "Reloj", automatico: false },
        { id: 3, modelo: "Zapatillas", automatico: true },
      ],
      removed: ["Botas"],
      added: ["Zapatillas"],
    });
  });

  it("si el accesorio por defecto ya estaba a mano, sigue una vez y manual", () => {
    const manual: SelectedAccessory[] = [
      { id: 3, modelo: "Zapatillas", automatico: false },
    ];
    expect(recalculateSelection(manual, available, "correr", "2026-05-01")).toEqual({
      selection: [{ id: 3, modelo: "Zapatillas", automatico: false }],
      removed: [],
      added: [],
    });
  });

  it("no añade retirados ni adquiridos después del día de la ruta", () => {
    expect(recalculateSelection([], available, "correr", "2026-05-01").selection).toEqual([
      { id: 3, modelo: "Zapatillas", automatico: true },
    ]);
    expect(recalculateSelection([], available, "correr", "2026-05-31").selection).toEqual([
      { id: 3, modelo: "Zapatillas", automatico: true },
    ]);
  });

  it("misma actividad sin cambios y día local con la zona horaria de la cuenta", () => {
    expect(recalculateSelection(selected, available, "caminar", "2026-05-01")).toEqual({
      selection: [
        { id: 1, modelo: "Botas", automatico: true },
        { id: 2, modelo: "Reloj", automatico: false },
      ],
      removed: [],
      added: [],
    });
    expect(localDay("2026-04-30T23:30:00.000Z", "Europe/Madrid")).toBe("2026-05-01");
    expect(localDay("2026-04-30T21:00:00.000Z", "Europe/Madrid")).toBe("2026-04-30");
  });
});
