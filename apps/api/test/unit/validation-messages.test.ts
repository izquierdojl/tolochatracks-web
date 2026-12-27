import { describe, expect, it } from "vitest";
import { z } from "zod";
import { spanishMessages } from "../../src/validation-messages.ts";

const message = (schema: z.ZodType, value: unknown) =>
  schema.safeParse(value, { error: spanishMessages }).error?.issues[0]?.message;

describe("Datos no válidos: mensajes en español", () => {
  it.each<[string, z.ZodType, unknown, string]>([
    ["campo ausente", z.string(), undefined, "Es obligatorio"],
    ["opción ausente", z.enum(["a", "b"]), undefined, "Es obligatorio"],
    ["tipo incorrecto", z.number(), "1", "Debe ser un número"],
    ["entero", z.int(), 1.5, "Debe ser un número entero"],
    ["texto vacío", z.string().min(1), "", "No puede estar vacío"],
    ["texto corto", z.string().min(12), "a", "Debe tener al menos 12 caracteres"],
    ["texto largo", z.string().max(3), "abcd", "Debe tener como máximo 3 caracteres"],
    ["lista larga", z.array(z.string()).max(1), ["a", "b"], "Debe tener como máximo 1 elemento"],
    ["número pequeño", z.number().min(5), 1, "Debe ser mayor o igual que 5"],
    ["número no positivo", z.number().positive(), 0, "Debe ser mayor que 0"],
    ["correo", z.email(), "x", "Debe ser un correo electrónico válido"],
    ["fecha y hora", z.iso.datetime(), "x", "Debe ser una fecha y hora ISO 8601 válida"],
    ["opción", z.enum(["a", "b"]), "c", "Debe ser uno de estos valores: «a», «b»"],
    ["campo de más", z.strictObject({}), { x: 1 }, "Campos no admitidos: «x»"],
  ])("%s", (_case, schema, value, expected) => {
    expect(message(schema, value)).toBe(expected);
  });

  it("lo no previsto usa la traducción incluida en Zod", () => {
    expect(message(z.number().multipleOf(5), 3)).toMatch(/múltiplo de 5/);
  });

  it("respeta el mensaje propio de un esquema", () => {
    expect(message(z.string().min(1, "Escribe un nombre"), "")).toBe("Escribe un nombre");
  });
});
