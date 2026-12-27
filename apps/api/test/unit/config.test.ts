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

describe("Configuración del proxy", () => {
  it("Valores por defecto: no confía en ningún proxy y exige HTTPS", () => {
    for (const env of [valid, { ...valid, TRUSTED_PROXIES: "", ALLOW_INSECURE_HTTP: "" }]) {
      expect(loadConfig(env)).toMatchObject({ trustedProxies: [], allowInsecureHttp: false });
    }
  });

  it("admite direcciones, rangos y los nombres de Express", () => {
    const env = {
      ...valid,
      TRUSTED_PROXIES:
        "uniquelocal, loopback,10.0.0.1,192.168.0.0/16,::1,fd00::/8,10.0.0.0/8,fc00::/7,::ffff:10.0.0.0/104",
      ALLOW_INSECURE_HTTP: "true",
    };

    expect(loadConfig(env)).toMatchObject({
      trustedProxies: [
        "uniquelocal",
        "loopback",
        "10.0.0.1",
        "192.168.0.0/16",
        "::1",
        "fd00::/8",
        "10.0.0.0/8",
        "fc00::/7",
        "::ffff:10.0.0.0/104",
      ],
      allowInsecureHttp: true,
    });
  });

  it.each([
    ["TRUSTED_PROXIES", "true"],
    ["TRUSTED_PROXIES", "1"],
    ["TRUSTED_PROXIES", "0.0.0.0/0"],
    ["TRUSTED_PROXIES", "::/0"],
    ["TRUSTED_PROXIES", "0.0.0.0/1,128.0.0.0/1"],
    ["TRUSTED_PROXIES", "10.0.0.0/7"],
    ["TRUSTED_PROXIES", "::/1,8000::/1"],
    ["TRUSTED_PROXIES", "fc00::/6"],
    // Express compara las IPv4 con los rangos IPv6 como `::ffff:a.b.c.d`.
    ["TRUSTED_PROXIES", "::ffff:0:0/96"],
    ["TRUSTED_PROXIES", "::ffff:0.0.0.0/97,::ffff:128.0.0.0/97"],
    ["TRUSTED_PROXIES", "::/8"],
    ["TRUSTED_PROXIES", "::1/64"],
    ["TRUSTED_PROXIES", "fe80::1%eth0"],
    ["TRUSTED_PROXIES", "10.0.0.0/33"],
    ["TRUSTED_PROXIES", "loopback,proxy.local"],
    ["ALLOW_INSECURE_HTTP", "1"],
    ["ALLOW_INSECURE_HTTP", "si"],
  ])("Valor no válido: %s=%s termina con error y nombra la variable", (name, value) => {
    const result = run({ ...valid, [name]: value });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(name);
  });
});
