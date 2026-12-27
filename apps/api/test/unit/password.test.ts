import { describe, expect, it } from "vitest";
import { COMMON_PASSWORDS } from "../../src/accounts/common-passwords.ts";
import { hashPassword, temporaryPassword, verifyPassword } from "../../src/accounts/password.ts";
import { passwordProblem } from "../../src/accounts/password-rules.ts";

const account = { email: "Senderista.Larga@example.org", name: "María de la Peña Roja" };
const problem = (password: string) => passwordProblem(password, account);

describe("Cálculo de contraseñas", () => {
  it("Almacenamiento: dos cálculos de la misma contraseña difieren y no la contienen", async () => {
    const password = "romero en la ladera";
    const [first, second] = await Promise.all([hashPassword(password), hashPassword(password)]);

    expect(first).not.toBe(second);
    expect(first).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(first).not.toContain(password);
    expect(await verifyPassword(password, first)).toBe(true);
    expect(await verifyPassword("romero en la umbría", first)).toBe(false);
  });

  it("un acento compuesto o descompuesto da el mismo resultado", async () => {
    const composed = "camino del pe\u00f1\u00f3n";
    const decomposed = composed.normalize("NFD");

    expect(decomposed).not.toBe(composed);
    expect(await verifyPassword(decomposed, await hashPassword(composed))).toBe(true);
  });

  it("las temporales son de 16 símbolos al azar, sin los que se confunden", () => {
    const values = Array.from({ length: 200 }, temporaryPassword);

    for (const value of values) {
      expect(value).toMatch(/^([a-km-np-z2-9]{4}-){3}[a-km-np-z2-9]{4}$/);
    }
    expect(new Set(values).size).toBe(values.length);
  });
});

describe("Reglas de la contraseña", () => {
  it("Frase con espacios y acentos: se acepta y sirve para entrar", async () => {
    const phrase = "pinos y romero en otoño 🌲";

    expect(problem(phrase)).toBeUndefined();
    expect(await verifyPassword(phrase, await hashPassword(phrase))).toBe(true);
  });

  it("Demasiado corta o larga: 11 y 129 caracteres se rechazan con su explicación", () => {
    expect(problem("abcdefghij🌲")).toContain("al menos 12");
    expect(problem("ñ".repeat(129))).toContain("como máximo 128");
    // Se cuentan caracteres, no bytes ni unidades UTF-16.
    expect(problem("🌲".repeat(12))).toBeUndefined();
    expect(problem("🌲".repeat(128))).toBeUndefined();
  });

  it("Contraseña previsible: común, el correo o el nombre, con otras mayúsculas", () => {
    const [common] = COMMON_PASSWORDS;

    expect(problem(common!.toUpperCase())).toContain("común");
    expect(problem("senderista.larga@EXAMPLE.org")).toContain("correo");
    expect(problem("MARÍA DE LA PEÑA ROJA")).toContain("nombre");
  });

  it("la lista de comunes solo tiene entradas de 12 caracteres o más, en minúsculas", () => {
    expect(COMMON_PASSWORDS.size).toBe(10_000);
    for (const entry of COMMON_PASSWORDS) {
      expect([...entry].length).toBeGreaterThanOrEqual(12);
      expect(entry).toBe(entry.toLowerCase());
    }
  });
});
