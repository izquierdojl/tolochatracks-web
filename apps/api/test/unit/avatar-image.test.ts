import { describe, expect, it } from "vitest";
import { avatarProblem } from "../../src/accounts/avatar-image.ts";
import { app0, dht, dqt, EOI, jpeg, segment, SOI, sof, sos } from "../fixtures/jpeg.ts";

/** Sustituye la longitud declarada de la primera aparición del marcador. */
function withLength(data: Buffer, marker: number, length: number) {
  const copy = Buffer.from(data);
  copy.writeUInt16BE(length, copy.indexOf(Buffer.from([0xff, marker])) + 2);
  return copy;
}

describe("Imagen admitida como avatar", () => {
  it.each([
    ["en escala de grises", jpeg()],
    ["en color", jpeg({ frame: [sof({ components: 3 }), dht()] })],
    ["sin APP0", jpeg({ head: [dqt()] })],
    ["de secuencia extendida", jpeg({ frame: [sof({ marker: 0xc1 }), dht()] })],
    [
      "progresivo, con varias pasadas",
      jpeg({ frame: [sof({ marker: 0xc2 }), dht()], tail: [dht(), sos(), Buffer.from([1, 2])] }),
    ],
    ["con intervalo de reinicio", jpeg({ head: [app0(), dqt(), segment(0xdd, [0, 4])] })],
  ])("admite un JPEG %s de 256 × 256", (_name, data) => {
    expect(avatarProblem(data)).toBeNull();
  });

  it.each([
    ["un PNG", Buffer.from("89504e470d0a1a0a0000000d49484452", "hex"), "formato"],
    ["un cuerpo vacío", Buffer.alloc(0), "formato"],
    ["solo el comienzo", SOI, "formato"],
    ["uno cortado", jpeg().subarray(0, -2), "formato"],
    ["uno cortado dentro de un segmento", jpeg().subarray(0, 30), "formato"],
    ["uno sin pasada", Buffer.concat([SOI, app0(), dqt(), sof(), dht(), EOI]), "formato"],
    ["uno sin SOF", jpeg({ frame: [dht()] }), "formato"],
    ["dos SOF", jpeg({ frame: [sof(), sof(), dht()] }), "formato"],
    ["un SOF sin pérdidas", jpeg({ frame: [sof({ marker: 0xc3 }), dht()] }), "formato"],
    ["dos componentes", jpeg({ frame: [sof({ components: 2 }), dht()] }), "formato"],
    ["otra anchura", jpeg({ frame: [sof({ width: 255 }), dht()] }), "medidas"],
    ["otra altura", jpeg({ frame: [sof({ height: 512 }), dht()] }), "medidas"],
    ["una longitud que se sale del archivo", withLength(jpeg(), 0xdb, 60_000), "formato"],
    ["una longitud menor que la mínima", withLength(jpeg(), 0xdb, 1), "formato"],
    ["una longitud más corta que la tabla", withLength(jpeg(), 0xdb, 20), "formato"],
    ["bytes de sobra en una tabla", jpeg({ head: [segment(0xdb, Array(70).fill(1))] }), "formato"],
  ])("Formato o medidas no admitidos: %s", (_name, data, problem) => {
    expect(avatarProblem(data)).toBe(problem);
  });

  const secret = Buffer.from("41.00000 -0.30000");
  it.each([
    ["metadatos EXIF", jpeg({ head: [app0(), segment(0xe1, secret), dqt()] })],
    ["un perfil de color", jpeg({ head: [app0(), segment(0xe2, secret), dqt()] })],
    ["un comentario", jpeg({ head: [app0(), segment(0xfe, secret), dqt()] })],
    ["un comentario entre pasadas", jpeg({ tail: [segment(0xfe, secret)] })],
    ["datos después del final", Buffer.concat([jpeg(), secret])],
    ["otra imagen después del final", Buffer.concat([jpeg(), jpeg()])],
    ["una miniatura en APP0", jpeg({ head: [app0([1, 1, 9, 9, 9]), dqt()] })],
    ["dimensiones de miniatura en APP0", jpeg({ head: [app0([1, 1]), dqt()] })],
    ["bytes de más en APP0", jpeg({ head: [app0([0, 0, ...secret]), dqt()] })],
    ["un APP0 que no es JFIF", jpeg({ head: [segment(0xe0, secret), dqt()] })],
    ["dos APP0", jpeg({ head: [app0(), app0(), dqt()] })],
  ])("Avatar con datos ocultos: %s", (_name, data) => {
    expect(avatarProblem(data)).toBe("datos");
  });
});
