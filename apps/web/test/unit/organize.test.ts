import { describe, expect, it } from "vitest";
import { apiFilters, knownTags, readFilters, withParams } from "../../src/tracks/filters.ts";
import { MAX_SELECTION, present, selectAll, toggle } from "../../src/tracks/selection.ts";
import { addTags } from "../../src/tracks/tagNames.ts";
import { daysLeft } from "../../src/tracks/trash.ts";

const filters = (query: string) => readFilters(new URLSearchParams(query));

describe("Búsqueda y etiquetas en la dirección", () => {
  it("se leen y se piden a la API, con las etiquetas repetidas", () => {
    const read = filters("texto=pe%C3%B1a+rroya&etiqueta=3&etiqueta=8&etiqueta=3");

    expect(apiFilters(read)).toEqual({ texto: "peña rroya", etiqueta: ["3", "8"] });
  });

  it.each(["texto=+++", `texto=${"a".repeat(201)}`, "etiqueta=x", "etiqueta=0&etiqueta=-1"])(
    "Dirección manipulada: %s se ignora",
    (query) => expect(apiFilters(filters(query))).toEqual({}),
  );

  it("ignora las etiquetas que la cuenta no tiene", () => {
    const read = knownTags(filters("etiqueta=3&etiqueta=9"), [{ id: 3 }]);

    expect(read.tags).toEqual([3]);
  });

  it("escribe y quita valores repetidos", () => {
    const params = new URLSearchParams("etiqueta=1&actividad=correr");

    expect(withParams(params, { etiqueta: ["2", "3"] }).toString()).toBe(
      "actividad=correr&etiqueta=2&etiqueta=3",
    );
    expect(withParams(params, { etiqueta: [] }).toString()).toBe("actividad=correr");
  });
});

describe("Selección de varias rutas", () => {
  const many = Array.from({ length: 125 }, (_, i) => i + 1);

  it("marca y desmarca", () => {
    expect(toggle([1], 2).ids).toEqual([1, 2]);
    expect(toggle([1, 2], 1).ids).toEqual([2]);
  });

  it("no pasa de 100 y lo indica", () => {
    const all = selectAll(many);

    expect(all).toEqual({ ids: many.slice(0, MAX_SELECTION), limited: true });
    expect(toggle(all.ids, 101)).toEqual({ ids: all.ids, limited: true });
    expect(toggle(all.ids, 1).ids).toHaveLength(99);
    expect(selectAll(many.slice(0, 100)).limited).toBe(false);
  });

  it("olvida las que ya no están cargadas", () => {
    expect(present([1, 2, 3], [3, 1])).toEqual([1, 3]);
  });
});

describe("Etiquetas elegidas", () => {
  it("añade las separadas por comas, sin repetir y como están guardadas", () => {
    expect(addTags(["Monte"], " monte ,  Con   nieve,,pirineos", ["Pirineos"])).toEqual([
      "Monte",
      "Con nieve",
      "Pirineos",
    ]);
    expect(addTags(["Aragon"], "Aragón")).toEqual(["Aragon", "Aragón"]);
  });
});

describe("Días en la papelera", () => {
  it("cuenta los días empezados", () => {
    const now = Date.parse("2026-05-01T00:00:00Z");

    expect(daysLeft("2026-05-31T00:00:00Z", now)).toBe("Quedan 30 días");
    expect(daysLeft("2026-05-01T01:00:00Z", now)).toBe("Queda 1 día");
  });
});
