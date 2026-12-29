import { describe, expect, it } from "vitest";
import { routeChanges } from "../../src/activity/changes.ts";
import { changeSchema } from "../../src/activity/events.ts";
import {
  createAccessoryBody,
  dayField,
  editAccessoryBody,
  modelField,
  priceField,
} from "../../src/accessories/input.ts";
import { isDay } from "../../src/accessories/names.ts";

const valid = {
  modelo: "Zapatillas ficticias",
  precioCentimos: 12000,
  adquirido: "2026-01-15",
};

describe("Límites de los accesorios", () => {
  it("modelo: de 1 a 100 caracteres, contados como Unicode y sin espacios sobrantes", () => {
    expect(modelField.safeParse("  Senda  ").data).toBe("Senda");
    expect(modelField.safeParse("🌲".repeat(100)).success).toBe(true);
    expect(modelField.safeParse("🌲".repeat(101)).success).toBe(false);
    expect(modelField.safeParse("   ").success).toBe(false);
    expect(modelField.safeParse("").success).toBe(false);
  });

  it("descripción: hasta 1.000 caracteres; vacía se quita", () => {
    expect(createAccessoryBody.safeParse({ ...valid, descripcion: "a".repeat(1000) }).success).toBe(true);
    expect(createAccessoryBody.safeParse({ ...valid, descripcion: "a".repeat(1001) }).success).toBe(false);
    expect(createAccessoryBody.parse({ ...valid, descripcion: "  " }).descripcion).toBeNull();
  });

  it("tipo: de 1 a 40 caracteres; vacío o nulo se quita", () => {
    expect(createAccessoryBody.safeParse({ ...valid, tipo: "a".repeat(40) }).success).toBe(true);
    expect(createAccessoryBody.safeParse({ ...valid, tipo: "a".repeat(41) }).success).toBe(false);
    expect(createAccessoryBody.parse({ ...valid, tipo: "  " }).tipo).toBeNull();
    expect(createAccessoryBody.parse({ ...valid, tipo: null }).tipo).toBeNull();
    expect(createAccessoryBody.parse({ ...valid, tipo: "  Zapas  " }).tipo).toBe("Zapas");
  });

  it("precio: de 0 a 100.000 € en céntimos enteros", () => {
    expect(priceField.safeParse(0).success).toBe(true);
    expect(priceField.safeParse(10_000_000).success).toBe(true);
    expect(priceField.safeParse(10_000_001).success).toBe(false);
    expect(priceField.safeParse(-1).success).toBe(false);
    expect(priceField.safeParse(12.5).success).toBe(false);
  });

  it("días: solo fechas reales con formato AAAA-MM-DD", () => {
    for (const day of ["2026-02-28", "2024-02-29", "2026-12-31"]) {
      expect(isDay(day)).toBe(true);
      expect(dayField.safeParse(day).success).toBe(true);
    }
    for (const day of ["2026-02-29", "2026-02-30", "2026-13-01", "2026-1-1", "mañana", "0999-01-01"]) {
      expect(isDay(day)).toBe(false);
      expect(dayField.safeParse(day).success).toBe(false);
    }
  });

  it("faltan datos obligatorios o la edición no cambia nada", () => {
    for (const field of ["modelo", "precioCentimos", "adquirido"]) {
      const body: Record<string, unknown> = { ...valid };
      delete body[field];
      expect(createAccessoryBody.safeParse(body).success).toBe(false);
    }
    expect(editAccessoryBody.safeParse({}).success).toBe(false);
    expect(editAccessoryBody.safeParse({ sustituir: true }).success).toBe(false);
    expect(editAccessoryBody.safeParse({ precioCentimos: 500 }).success).toBe(true);
  });
});

describe("Cambios sin valor en el registro", () => {
  it("precio y descripción solo indican que cambiaron; el esquema los admite", () => {
    const changes = [
      { campo: "precio" },
      { campo: "descripcion" },
      { campo: "notas" },
    ];
    for (const change of changes) {
      expect(changeSchema.parse(change)).toEqual(change);
      expect(JSON.stringify(change)).not.toMatch(/\d|texto/);
    }
  });

  it("accesorios con el mismo modelo: el cambio se decide por identificador", () => {
    const changes = routeChanges(
      {
        nombre: null,
        actividad: "correr",
        etiquetas: [],
        accesorios: [{ id: 1, modelo: "Zapatillas" }],
      },
      {
        nombre: null,
        actividad: "correr",
        etiquetas: [],
        accesorios: [{ id: 2, modelo: "Zapatillas" }],
      },
      false,
    );
    expect(changes).toEqual([
      { campo: "accesorios", antes: ["Zapatillas"], despues: ["Zapatillas"] },
    ]);
  });
});
