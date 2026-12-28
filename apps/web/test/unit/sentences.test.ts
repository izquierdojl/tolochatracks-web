import { describe, expect, it } from "vitest";
import { changeText, sentence } from "../../src/activity/sentences.ts";

const EVENTS: [string, string][] = [
  ["importacion", "importar"],
  ["importacion", "reemplazar"],
  ["importacion", "restaurar"],
  ["ruta", "editada"],
  ["ruta", "papelera"],
  ["ruta", "restaurada"],
  ["ruta", "eliminada"],
  ["ruta", "papelera_vaciada"],
  ["ruta", "caducada"],
  ["etiqueta", "lote"],
  ["etiqueta", "renombrada"],
  ["etiqueta", "unida"],
  ["etiqueta", "eliminada"],
  ["acceso", "entrada"],
  ["acceso", "salida"],
  ["acceso", "rechazado"],
  ["acceso", "clave_cambiada"],
  ["acceso", "clave_temporal"],
  ["acceso", "clave_recuperada"],
  ["acceso", "desactivada"],
  ["acceso", "reactivada"],
  ["acceso", "registro_vaciado"],
  ["cuenta", "datos"],
  ["cuenta", "avatar"],
  ["cuenta", "avatar_quitado"],
  ["descarga", "gpx"],
  ["descarga", "json"],
  ["descarga", "original"],
];

describe("Frases del registro", () => {
  it.each(EVENTS)("Frase para %s/%s", (tipo, suceso) => {
    const text = sentence({ tipo: tipo as never, suceso, numeroRutas: 1 });

    expect(text).not.toBe("");
    expect(text).not.toBe("Actividad");
  });

  it("Suceso desconocido: «Actividad» sin fallar", () => {
    expect(sentence({ tipo: "ruta", suceso: "inventado", numeroRutas: 0 })).toBe("Actividad");
    expect(sentence({ tipo: "otro" as never, suceso: "x", numeroRutas: 0 })).toBe("Actividad");
  });

  it.each([
    ["ruta", "restaurada", "Restauración de una ruta", "Restauración de varias rutas"],
    ["ruta", "caducada", "Eliminación de una ruta caducada", "Eliminación de varias rutas caducadas"],
    ["etiqueta", "lote", "Cambio de etiquetas en una ruta", "Cambio de etiquetas en varias rutas"],
  ] as const)("Singular y plural de %s/%s", (tipo, suceso, one, many) => {
    expect(sentence({ tipo, suceso, numeroRutas: 1 })).toBe(one);
    expect(sentence({ tipo, suceso, numeroRutas: 40 })).toBe(many);
  });

  it("Cambio de notas: dice que cambiaron sin mostrar valores", () => {
    expect(changeText({ campo: "notas" })).toBe("Notas cambiadas");
  });
});
