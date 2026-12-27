// Comprueba la imagen y docker-compose.yml con proyectos de Compose propios y
// desechables. Solo borra los proyectos, la carpeta y la imagen que él crea.
// Con SMOKE_IMAGE usa una imagen ya construida y no la borra.
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { networkInterfaces, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";

const root = resolve(import.meta.dirname, "..");
const id = randomBytes(4).toString("hex");
const image = process.env.SMOKE_IMAGE ?? `tolochatracks-smoke:${id}`;
const work = mkdtempSync(join(tmpdir(), "tt-smoke-"));
const passwords = { app: `app-${randomBytes(12).toString("hex")}`, root: `root-${randomBytes(12).toString("hex")}` };
const projects: NodeJS.ProcessEnv[] = [];

/** Entorno limpio: las variables de quien ejecuta no deben influir en Compose. */
const baseEnv: NodeJS.ProcessEnv = Object.fromEntries(
  ["PATH", "HOME", "DOCKER_HOST", "DOCKER_CONFIG", "DOCKER_CONTEXT", "XDG_RUNTIME_DIR"]
    .filter((name) => process.env[name])
    .map((name) => [name, process.env[name]]),
);

function run(command: string, args: string[], env = baseEnv) {
  return spawnSync(command, args, { cwd: work, env, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

function must(command: string, args: string[], env = baseEnv): string {
  const result = run(command, args, env);
  assert.equal(result.status, 0, `${command} ${args.join(" ")}\n${result.stdout}\n${result.stderr}`);
  return result.stdout.trim();
}

const compose = (env: NodeJS.ProcessEnv, ...args: string[]) => must("docker", ["compose", ...args], env);

async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address() as { port: number };
  await new Promise((done) => server.close(done));
  return port;
}

/** Como la persona que instala: copia el ejemplo y define las contraseñas. */
async function project(suffix: string, values: Record<string, string>) {
  const port = await freePort();
  const settings = { APP_PORT: String(port), TOLOCHATRACKS_IMAGE: image, ...values };
  let content = readFileSync(join(root, ".env.example"), "utf8");
  for (const [name, value] of Object.entries(settings)) {
    content = content.replace(new RegExp(`^(# )?${name}=.*$`, "m"), `${name}=${value}`);
  }
  const envFile = join(work, `${suffix}.env`);
  writeFileSync(envFile, content, { mode: 0o600 });
  const env: NodeJS.ProcessEnv = {
    ...baseEnv,
    COMPOSE_FILE: join(root, "docker-compose.yml"),
    COMPOSE_PROJECT_NAME: `tt-smoke-${id}-${suffix}`,
    COMPOSE_ENV_FILES: envFile,
  };
  projects.push(env);
  return { env, url: `http://127.0.0.1:${port}`, port };
}

const up = (env: NodeJS.ProcessEnv) => compose(env, "up", "-d", "--wait", "--no-build");

function sql(env: NodeJS.ProcessEnv, statement: string): string {
  return compose(env, "exec", "-T", "db", "sh", "-c",
    `MYSQL_PWD="$MARIADB_ROOT_PASSWORD" mariadb -u root -N tolochatracks -e "${statement}"`);
}

/** Comandos del bloque marcado en la guía, para probar exactamente lo documentado. */
function documented(marker: string): string {
  const guide = readFileSync(join(root, "docs/instalacion.md"), "utf8");
  const block = guide.match(new RegExp(`<!-- smoke:${marker} -->\\s*\`\`\`sh\\n([\\s\\S]*?)\`\`\``))?.[1];
  assert.ok(block, `Falta el bloque «${marker}» en docs/instalacion.md`);
  return block;
}

const logs = (env: NodeJS.ProcessEnv) => compose(env, "logs", "--no-color");

function noSecrets(env: NodeJS.ProcessEnv) {
  const output = logs(env);
  for (const secret of Object.values(passwords)) assert.ok(!output.includes(secret), "Hay una contraseña en los registros");
}

const step = (name: string) => console.log(`- ${name}`);

async function main() {
  if (!process.env.SMOKE_IMAGE) {
    step("Construcción de la imagen");
    must("docker", ["build", "-t", image, root]);
  }

  step("Falta una contraseña");
  for (const [missing, values] of [
    ["DB_PASSWORD", { DB_ROOT_PASSWORD: passwords.root }],
    ["DB_ROOT_PASSWORD", { DB_PASSWORD: passwords.app }],
  ] as const) {
    const incomplete = await project(`falta-${missing.toLowerCase()}`, values);
    const result = run("docker", ["compose", "up", "-d", "--no-build"], incomplete.env);
    assert.notEqual(result.status, 0);
    assert.ok(result.stderr.includes(missing), result.stderr);
    const containers = must("docker", ["ps", "-aq", "--filter", `label=com.docker.compose.project=${incomplete.env.COMPOSE_PROJECT_NAME}`]);
    assert.equal(containers, "", "No debía crearse ningún contenedor");
  }

  const values = { DB_PASSWORD: passwords.app, DB_ROOT_PASSWORD: passwords.root };
  const first = await project("uno", values);

  step("Primera instalación");
  up(first.env);
  const health = await fetch(`${first.url}/api/v1/health`);
  assert.equal(health.status, 200);
  assert.equal(((await health.json()) as { status: string }).status, "ok");
  assert.match(await (await fetch(first.url)).text(), /<title>TolochaTracks<\/title>/);
  const appId = compose(first.env, "ps", "-q", "app");
  assert.equal(must("docker", ["inspect", "-f", "{{.State.Health.Status}}", appId]), "healthy");

  step("Puertos publicados");
  const published = (service: string) => {
    const container = compose(first.env, "ps", "-q", service);
    const ports = JSON.parse(must("docker", ["inspect", "-f", "{{json .NetworkSettings.Ports}}", container])) as
      Record<string, { HostIp: string; HostPort: string }[] | null>;
    return Object.values(ports).flatMap((bindings) => bindings ?? []);
  };
  assert.deepEqual(published("db"), []);
  assert.deepEqual(published("app"), [{ HostIp: "127.0.0.1", HostPort: String(first.port) }]);
  for (const address of Object.values(networkInterfaces()).flat()) {
    if (!address || address.internal || address.family !== "IPv4") continue;
    await assert.rejects(fetch(`http://${address.address}:${first.port}`, { signal: AbortSignal.timeout(2000) }));
  }

  step("Usuario del proceso");
  const status = compose(first.env, "exec", "-T", "app", "cat", "/proc/1/status");
  assert.notEqual(status.match(/^Uid:\s+(\d+)/m)?.[1], "0");

  step("Secretos protegidos");
  noSecrets(first.env);

  step("Recrear los contenedores");
  sql(first.env, "CREATE TABLE prueba_humo (texto varchar(100))");
  sql(first.env, "INSERT INTO prueba_humo VALUES ('Peñarroya ⛰️🌲')");
  const read = (env: NodeJS.ProcessEnv) => sql(env, "SELECT texto FROM prueba_humo");
  compose(first.env, "down");
  up(first.env);
  assert.equal(read(first.env), "Peñarroya ⛰️🌲");

  step("Copia y restauración");
  must("sh", ["-euc", documented("copia")], first.env);
  const second = await project("dos", values);
  up(second.env);
  must("sh", ["-euc", documented("restauracion")], second.env);
  assert.equal(read(second.env), "Peñarroya ⛰️🌲");
  assert.equal((await fetch(`${second.url}/api/v1/health`)).status, 200);

  step("Parada con una petición en curso");
  const container = compose(first.env, "ps", "-q", "app");
  // Con MariaDB en pausa, el estado tarda unos segundos en responder.
  compose(first.env, "pause", "db");
  const pending = fetch(`${first.url}/api/v1/health`);
  await new Promise((done) => setTimeout(done, 500));
  const started = Date.now();
  const stop = spawn("docker", ["stop", "-t", "10", container], { env: baseEnv, stdio: "ignore" });
  const stopped = new Promise((done) => stop.on("exit", done));
  assert.equal((await pending).status, 503);
  assert.equal(await stopped, 0);
  assert.ok(Date.now() - started < 10_000, "La parada ha tardado 10 segundos o más");
  assert.equal(must("docker", ["inspect", "-f", "{{.State.ExitCode}}", container]), "0");
  noSecrets(first.env);
  compose(first.env, "unpause", "db");

  step("Parada durante el arranque");
  compose(first.env, "stop", "db");
  compose(first.env, "up", "-d", "--no-build", "--no-deps", "app");
  for (let i = 0; !must("docker", ["logs", "--since", "10s", container]).includes("Esperando a MariaDB"); i++) {
    assert.ok(i < 40, "La aplicación no llegó a esperar a MariaDB");
    await new Promise((done) => setTimeout(done, 250));
  }
  const waiting = Date.now();
  must("docker", ["stop", "-t", "10", container]);
  assert.ok(Date.now() - waiting < 10_000, "La parada ha tardado 10 segundos o más");
  assert.equal(must("docker", ["inspect", "-f", "{{.State.ExitCode}}", container]), "0");

  console.log("Comprobación de humo correcta.");
}

try {
  await main();
} catch (error) {
  process.exitCode = 1;
  console.error(error);
  for (const env of projects) console.error(run("docker", ["compose", "logs", "--no-color", "--tail", "50"], env).stdout);
} finally {
  for (const env of projects) run("docker", ["compose", "down", "-v", "--remove-orphans"], env);
  if (!process.env.SMOKE_IMAGE) run("docker", ["image", "rm", image]);
  rmSync(work, { recursive: true, force: true });
}
