import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkVersion, compareVersions, latestPublished, setVersion } from "../version.ts";

let root: string;
const write = (path: string, value: object) => writeFileSync(join(root, path), JSON.stringify(value));
const read = (path: string) => JSON.parse(readFileSync(join(root, path), "utf8"));

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "tt-version-"));
  mkdirSync(join(root, "apps/api"), { recursive: true });
  mkdirSync(join(root, "e2e"));
  write("package.json", { name: "raiz", version: "0.1.0", workspaces: ["apps/*", "e2e"] });
  write("apps/api/package.json", { name: "api", version: "0.1.0" });
  write("e2e/package.json", { name: "e2e", version: "0.1.0" });
  write("package-lock.json", {
    version: "0.1.0",
    packages: { "": { version: "0.1.0" }, "apps/api": { version: "0.1.0" }, e2e: { version: "0.1.0" } },
  });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("Versión nueva en cada publicación", () => {
  it("Versión superior: 0.2.0 en todos los paquetes tras publicar 0.1.0", () => {
    setVersion(root, "0.2.0");

    expect(checkVersion(root, "0.1.0")).toEqual([]);
    expect(read("apps/api/package.json").version).toBe("0.2.0");
    expect(read("e2e/package.json").version).toBe("0.2.0");
    expect(read("package-lock.json").packages["apps/api"].version).toBe("0.2.0");
  });

  it("Primera publicación: sin etiquetas se acepta cualquier versión válida", () => {
    execFileSync("git", ["init", "-q"], { cwd: root });

    expect(latestPublished(root)).toBeUndefined();
    expect(checkVersion(root, latestPublished(root))).toEqual([]);
  });

  it.each(["0.1.0", "0.2.0"])("Versión sin subir: falla frente a la publicada %s e indica ambas", (published) => {
    const [problem] = checkVersion(root, published);

    expect(problem).toContain("0.1.0");
    expect(problem).toContain(published);
  });

  it("Paquetes desincronizados: falla y nombra el paquete", () => {
    write("e2e/package.json", { name: "e2e", version: "0.0.9" });

    expect(checkVersion(root, undefined)).toEqual([expect.stringContaining("El paquete e2e")]);
  });

  it("la última publicada es la etiqueta mayor, no la última creada", () => {
    const git = (...args: string[]) => execFileSync("git", args, { cwd: root });
    git("init", "-q");
    git("-c", "user.name=t", "-c", "user.email=t@example.org", "commit", "-q", "--allow-empty", "-m", "x");
    for (const tag of ["v0.10.0", "v0.9.0", "vieja"]) git("tag", tag);

    expect(latestPublished(root)).toBe("0.10.0");
  });

  it("ordena las preversiones antes de su versión final", () => {
    expect(compareVersions("1.0.0-rc.2", "1.0.0-rc.10")).toBeLessThan(0);
    expect(compareVersions("1.0.0-rc.1", "1.0.0")).toBeLessThan(0);
  });
});
