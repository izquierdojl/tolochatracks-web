import { describe, expect, it } from "vitest";
import {
  cleanName,
  cleanNotes,
  cleanTag,
  importedName,
  importedNotes,
  importedTags,
  isTag,
  length,
} from "../../src/tags/names.ts";
import { likePattern, words } from "../../src/tracks/search.ts";

describe("Normalización de nombre, notas y etiquetas", () => {
  it("recorta los extremos; lo que solo son espacios queda vacío", () => {
    expect(cleanName("  Senda  larga ")).toBe("Senda  larga");
    expect(cleanNotes(" \n\t ")).toBe("");
    expect(cleanTag("\u00a0 Con \t  nieve ")).toBe("Con nieve");
  });

  it("quita los caracteres de control sin juntar palabras; las notas conservan sus saltos", () => {
    expect(cleanName("a\u0000b\tc\nd\u009f")).toBe("ab c d");
    expect(cleanName("a\r\n\n\tb\rc")).toBe("a b c");
    expect(cleanNotes("a\r\nb\tc\u0007\rd")).toBe("a\nb\tcd");
    expect(cleanTag("Con\nnieve")).toBe("Con nieve");
  });

  it("compone los acentos (NFC)", () => {
    expect(cleanTag("Arago\u0301n")).toBe("Aragón");
    expect(cleanName("Pen\u0303a")).toBe("Peña");
  });

  it("cuenta caracteres Unicode, no unidades UTF-16", () => {
    expect(length("🌲".repeat(40))).toBe(40);
    expect(isTag("🌲".repeat(40))).toBe(true);
    expect(isTag("🌲".repeat(41))).toBe(false);
    expect(isTag("")).toBe(false);
    expect(isTag("a,b")).toBe(false);
  });

  it("lo que llega de un archivo se recorta u omite", () => {
    expect(importedName("🌲".repeat(201))).toBe("🌲".repeat(200));
    expect(importedName("   ")).toBeNull();
    expect(importedName(3)).toBeNull();
    expect(importedNotes("n".repeat(5001))).toHaveLength(5000);
    expect(importedNotes(["x"])).toBeNull();
    expect(importedTags(["a", 1, "", "b,c", " d "])).toEqual(["a", "d"]);
    expect(importedTags("a")).toEqual([]);
  });
});

describe("Palabras de la búsqueda", () => {
  it("separa por espacios y escapa los comodines", () => {
    expect(words("  al   100% ")).toEqual(["al", "100%"]);
    expect(likePattern("a_b%\\")).toBe("%a\\_b\\%\\\\%");
  });
});
