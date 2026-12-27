import { describe, expect, it } from "vitest";
import { initials } from "../../src/account/initials.ts";

describe("Sin avatar", () => {
  it.each([
    ["Ana", "A"],
    ["Ana del Pinar", "AD"],
    ["  berta   Umbría  ", "BU"],
    ["Álvaro Íñiguez Otro", "ÁÍ"],
    // Acento como marca aparte: no se separa de su letra.
    ["e\u0301lena", "E\u0301"],
    ["🌲 Pinar", "🌲P"],
    ["👩‍🌾 👨‍👩‍👧 Monte", "👩‍🌾👨‍👩‍👧"],
    ["🇪🇸", "🇪🇸"],
  ])("iniciales de «%s»: %s", (name, expected) => {
    expect(initials(name)).toBe(expected);
  });
});
