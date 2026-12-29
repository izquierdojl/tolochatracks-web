import { describe, expect, it } from "vitest";
import { jpegProblem } from "../../src/images/jpeg.ts";
import { app0, dht, dqt, jpeg, segment, sof } from "../fixtures/jpeg.ts";

const allowed = (width: number, height: number) =>
  width >= 1 && height >= 1 && width <= 1024 && height <= 1024;

describe("Medidas variables de un JPEG", () => {
  it("admite cualquier tamaño dentro del límite que juzga quien llama", () => {
    for (const [width, height] of [
      [1, 1],
      [1024, 1024],
      [1024, 512],
      [300, 200],
    ]) {
      const image = jpeg({ frame: [sof({ width, height }), dht()] });
      expect(jpegProblem(image, allowed)).toBeNull();
    }
  });

  it("rechaza por medidas el cero y lo que pasa de 1.024 píxeles por lado", () => {
    for (const [width, height] of [
      [0, 100],
      [100, 0],
      [1025, 100],
      [100, 1025],
    ]) {
      const image = jpeg({ frame: [sof({ width, height }), dht()] });
      expect(jpegProblem(image, allowed)).toBe("medidas");
    }
  });

  it("sigue distinguiendo formato y datos ocultos", () => {
    expect(jpegProblem(Buffer.from("no es jpeg"), allowed)).toBe("formato");
    const withExif = jpeg({ head: [app0(), segment(0xe1, Buffer.from("Exif")), dqt()] });
    expect(jpegProblem(withExif, allowed)).toBe("datos");
  });
});
