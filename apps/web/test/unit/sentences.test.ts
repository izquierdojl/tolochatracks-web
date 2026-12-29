import { describe, expect, it } from "vitest";
import {
  changeText,
  formatChangeValue,
  sentence,
} from "../../src/activity/sentences.ts";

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
  ["accesorio", "creado"],
  ["accesorio", "editado"],
  ["accesorio", "retirado"],
  ["accesorio", "reactivado"],
  ["accesorio", "eliminado"],
  ["accesorio", "foto"],
  ["accesorio", "foto_quitada"],
  ["accesorio", "lote"],
  ["accesorio", "tipo_renombrado"],
  ["accesorio", "tipo_unido"],
  ["accesorio", "tipo_eliminado"],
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
    ["accesorio", "lote", "Cambio de accesorios en una ruta", "Cambio de accesorios en varias rutas"],
  ] as const)("Singular y plural de %s/%s", (tipo, suceso, one, many) => {
    expect(sentence({ tipo, suceso, numeroRutas: 1 })).toBe(one);
    expect(sentence({ tipo, suceso, numeroRutas: 40 })).toBe(many);
  });

  it("Cambio de notas, precio o descripción: dice que cambiaron sin mostrar valores", () => {
    expect(changeText({ campo: "notas" })).toBe("Notas cambiadas");
    expect(changeText({ campo: "precio" })).toBe("Precio cambiado");
    expect(changeText({ campo: "descripcion" })).toBe("Descripción cambiada");
  });

  it("Retirada de un accesorio: la frase usa «Retirada»", () => {
    expect(sentence({ tipo: "accesorio", suceso: "retirado", numeroRutas: 1 })).toBe(
      "Retirada de un accesorio",
    );
  });

  it("Actividades y fechas en el registro: etiquetas de actividad y formato de la web", () => {
    expect(
      changeText({
        campo: "actividades",
        antes: ["caminar"],
        despues: ["correr", "senderismo"],
      }),
    ).toBe("Actividades: Caminar → Correr, Senderismo");
    expect(changeText({ campo: "actividades", antes: [], despues: [] })).toBe(
      "Actividades: ninguna → ninguna",
    );
    expect(
      changeText({
        campo: "adquirido",
        antes: "2026-04-30",
        despues: "2026-05-01",
      }),
    ).toBe("Fecha de adquisición: 30 de abril de 2026 → 1 de mayo de 2026");
    expect(formatChangeValue("fecha", "2026-05-01")).toBe("1 de mayo de 2026");
  });
});
