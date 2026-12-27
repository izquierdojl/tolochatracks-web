import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig } from "../../src/config.ts";
import { createLogger } from "../../src/logger.ts";

const valid = { DB_HOST: "db", DB_NAME: "tt", DB_USER: "tt", DB_PASSWORD: "s3creta-larga" };
const entry = fileURLToPath(new URL("../../src/index.ts", import.meta.url));

function run(env: Record<string, string>) {
  return spawnSync(process.execPath, [entry], {
    env: { PATH: process.env.PATH, ...env },
    encoding: "utf8",
    timeout: 20_000,
  });
}

describe("Configuración validada", () => {
  it("acepta la configuración mínima y aplica los valores por defecto", () => {
    expect(loadConfig(valid)).toMatchObject({ port: 3000, db: { port: 3306 } });
  });

  it("Configuración no válida: enumera los nombres de todas las variables afectadas", () => {
    const env = { ...valid, DB_HOST: "", DB_USER: undefined, PORT: "no-es-un-puerto" };

    expect(() => loadConfig(env)).toThrow(ConfigError);
    try {
      loadConfig(env);
    } catch (error) {
      expect((error as ConfigError).variables.sort()).toEqual(["DB_HOST", "DB_USER", "PORT"]);
      expect((error as Error).message).not.toContain("no-es-un-puerto");
    }
  });

  it("Configuración no válida: la aplicación termina con error", () => {
    const result = run({ PORT: "0" });

    expect(result.status).toBe(1);
    for (const name of ["PORT", "DB_HOST", "DB_NAME", "DB_USER", "DB_PASSWORD"]) {
      expect(result.stderr).toContain(name);
    }
  });

  it("Secretos protegidos: un fallo de configuración no muestra la contraseña", () => {
    const result = run({ DB_PASSWORD: "s3creta-larga", PORT: "-1" });

    expect(result.status).toBe(1);
    expect(result.stdout + result.stderr).not.toContain("s3creta-larga");
  });

  it("Secretos protegidos: los registros ocultan los secretos, también en errores", () => {
    const lines: string[] = [];
    const logger = createLogger({
      secrets: ["s3creta-larga"],
      write: (line) => lines.push(line),
      writeError: (line) => lines.push(line),
    });

    logger.info("conectando con s3creta-larga");
    logger.error("fallo", new Error("acceso denegado: s3creta-larga"));

    expect(lines.join("\n")).not.toContain("s3creta-larga");
    expect(lines[0]).toBe("conectando con ***");
  });
});
