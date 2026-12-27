// Versión única del proyecto.
//   node scripts/version.ts set X.Y.Z   la propaga a todos los paquetes
//   node scripts/version.ts check       exige que supere a la última publicada
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

export const isVersion = (version: string) => SEMVER.test(version);

/** Orden de versiones semánticas: negativo si `a` es anterior a `b`. */
export function compareVersions(a: string, b: string): number {
  const [x, y] = [a, b].map((version) => {
    const match = SEMVER.exec(version);
    if (!match) throw new Error(`«${version}» no es una versión semántica`);
    return { core: match.slice(1, 4).map(Number), pre: match[4]?.split(".") };
  }) as [{ core: number[]; pre?: string[] }, { core: number[]; pre?: string[] }];

  for (let i = 0; i < 3; i++) if (x.core[i] !== y.core[i]) return x.core[i]! - y.core[i]!;
  // Una preversión es anterior a su versión final.
  if (!x.pre || !y.pre) return Number(!x.pre) - Number(!y.pre);
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const [p, q] = [x.pre[i], y.pre[i]];
    if (p === q) continue;
    if (p === undefined || q === undefined) return p === undefined ? -1 : 1;
    const [n, m] = [/^\d+$/.test(p), /^\d+$/.test(q)];
    if (n && m) return Number(p) - Number(q);
    if (n !== m) return n ? -1 : 1;
    return p < q ? -1 : 1;
  }
  return 0;
}

const readJson = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const writeJson = (path: string, value: unknown) => writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);

/** Carpetas de los workspaces declarados en el `package.json` raíz. */
function workspaces(root: string): string[] {
  const patterns = readJson(join(root, "package.json")).workspaces as string[];
  return patterns
    .flatMap((pattern) =>
      pattern.endsWith("/*")
        ? readdirSync(join(root, pattern.slice(0, -2))).map((name) => `${pattern.slice(0, -2)}/${name}`)
        : [pattern],
    )
    .filter((dir) => existsSync(join(root, dir, "package.json")));
}

export function setVersion(root: string, version: string): void {
  if (!isVersion(version)) throw new Error(`«${version}» no es una versión semántica`);
  const dirs = ["", ...workspaces(root)];
  for (const dir of dirs) {
    const path = join(root, dir, "package.json");
    writeJson(path, { ...readJson(path), version });
  }
  const lockPath = join(root, "package-lock.json");
  if (!existsSync(lockPath)) return;
  const lock = readJson(lockPath);
  lock.version = version;
  for (const dir of dirs) if (lock.packages[dir]) lock.packages[dir].version = version;
  writeJson(lockPath, lock);
}

/** Devuelve los problemas encontrados; vacío si la versión se puede publicar. */
export function checkVersion(root: string, published: string | undefined): string[] {
  const { version } = readJson(join(root, "package.json")) as { version: string };
  if (!isVersion(version)) return [`La versión «${version}» no es una versión semántica`];

  const problems = workspaces(root).flatMap((dir) => {
    const pkg = readJson(join(root, dir, "package.json")) as { name: string; version: string };
    return pkg.version === version
      ? []
      : [`El paquete ${pkg.name} tiene la versión ${pkg.version} y el proyecto la ${version}`];
  });
  if (published && compareVersions(version, published) <= 0) {
    problems.push(`La versión ${version} no supera a la publicada ${published}`);
  }
  return problems;
}

/** La mayor de las etiquetas `vX.Y.Z` del repositorio. */
export function latestPublished(root: string): string | undefined {
  return execFileSync("git", ["tag", "--list", "v*"], { cwd: root, encoding: "utf8" })
    .split("\n")
    .map((tag) => tag.slice(1))
    .filter(isVersion)
    .sort(compareVersions)
    .at(-1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const root = resolve(import.meta.dirname, "..");
  const [command, value] = process.argv.slice(2);
  if (command === "set" && value) {
    setVersion(root, value);
    console.log(`Versión ${value} en todos los paquetes.`);
  } else if (command === "check") {
    const published = latestPublished(root);
    const problems = checkVersion(root, published);
    for (const problem of problems) console.error(problem);
    if (problems.length) process.exitCode = 1;
    else console.log(`Versión correcta. Última publicada: ${published ?? "ninguna"}.`);
  } else {
    console.error("Uso: node scripts/version.ts set X.Y.Z | check");
    process.exitCode = 1;
  }
}
