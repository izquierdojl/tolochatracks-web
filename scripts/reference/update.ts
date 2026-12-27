// Regenera las cifras de referencia con el código de la app, en una copia temporal
// del commit fijado: la carpeta de la app no se toca.
// Uso: npm run reference:update -- <carpeta de la app>
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { referenceRoutes } from "./routes.ts";

/** Versión de la app con la que deben coincidir los cálculos. */
export const APP = { version: "0.13.3", commit: "54c4961" };

const root = resolve(import.meta.dirname, "../..");
const output = join(root, "apps/api/test/fixtures/reference");

function run(command: string, args: string[], cwd: string, env = process.env) {
  const { status } = spawnSync(command, args, { cwd, env, stdio: "inherit" });
  if (status !== 0) throw new Error(`Ha fallado: ${command} ${args.join(" ")}`);
}

function main(source: string) {
  const work = mkdtempSync(join(tmpdir(), "tt-reference-"));
  try {
    const app = join(work, "app");
    const data = join(work, "data");
    mkdirSync(data);
    run("git", ["clone", "--quiet", "--no-hardlinks", source, app], work);
    run("git", ["checkout", "--quiet", "--detach", APP.commit], app);
    copyFileSync(
      join(import.meta.dirname, "generate_test.dart"),
      join(app, "test/reference_generate_test.dart"),
    );
    for (const [name, route] of Object.entries(referenceRoutes())) {
      writeFileSync(join(data, `${name}.input.json`), `${JSON.stringify(route)}\n`);
    }
    run("flutter", ["test", "test/reference_generate_test.dart"], app, {
      ...process.env,
      REFERENCE_DIR: data,
    });

    rmSync(output, { recursive: true, force: true });
    mkdirSync(output, { recursive: true });
    for (const file of readdirSync(data)) copyFileSync(join(data, file), join(output, file));
    writeFileSync(join(output, "app.json"), `${JSON.stringify(APP)}\n`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

const source = process.argv[2];
if (!source) {
  console.error("Uso: npm run reference:update -- <carpeta de la app>");
  process.exitCode = 1;
} else {
  main(resolve(source));
}
