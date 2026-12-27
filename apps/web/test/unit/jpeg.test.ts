import { describe, expect, it } from "vitest";
import { avatarProblem } from "../../../api/src/accounts/avatar-image.ts";
import { app0, dqt, jpeg, segment } from "../../../api/test/fixtures/jpeg.ts";
import { stripMetadata } from "../../src/account/jpeg.ts";

const hidden = Buffer.from("41.00000 -0.30000");
const strip = (data: Buffer) => Buffer.from(stripMetadata(data));

describe("Foto con ubicación", () => {
  const metadata = [
    ...Array.from({ length: 15 }, (_, i) => segment(0xe1 + i, hidden)),
    segment(0xfe, hidden),
  ];
  const dirty = jpeg({
    head: [app0(), ...metadata, dqt()],
    tail: [segment(0xfe, hidden), segment(0xe2, hidden)],
  });

  it("quita de APP1 a APP15 y los comentarios sin tocar lo demás", () => {
    expect(avatarProblem(dirty)).toBe("datos");
    expect(strip(dirty)).toEqual(jpeg());
  });

  it("el resultado pasa la comprobación del servidor", () => {
    expect(avatarProblem(strip(dirty))).toBeNull();
  });

  it("deja como está un JPEG sin metadatos", () => {
    expect(strip(jpeg())).toEqual(jpeg());
  });

  it("no altera lo que no entiende, que rechazará la API", () => {
    for (const data of [Buffer.from("no es un JPEG"), jpeg().subarray(0, 40), Buffer.alloc(0)]) {
      expect(strip(data)).toEqual(Buffer.from(data));
    }
  });
});
