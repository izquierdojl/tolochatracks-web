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
import { jpeg } from "../apps/api/test/fixtures/jpeg.ts";
import { gpx } from "../apps/api/test/fixtures/tracks.ts";

const root = resolve(import.meta.dirname, "..");
const id = randomBytes(4).toString("hex");
const image = process.env.SMOKE_IMAGE ?? `tolochatracks-smoke:${id}`;
const work = mkdtempSync(join(tmpdir(), "tt-smoke-"));
const passwords = {
  app: `app-${randomBytes(12).toString("hex")}`,
  root: `root-${randomBytes(12).toString("hex")}`,
  admin: `admin-${randomBytes(12).toString("hex")}`,
  /** La que elige el administrador antes de importar. */
  chosen: `elegida-${randomBytes(12).toString("hex")}`,
};
/** El correo del comando de recuperación que aparece en la guía. */
const adminEmail = "admin@example.org";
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

/** Como la persona que instala: copia el ejemplo y define lo necesario. */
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
  return { env, url: `http://127.0.0.1:${port}`, port, envFile };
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

/** Entra como lo haría la web y devuelve el estado y la cuenta. */
async function signIn(url: string, password: string) {
  const send = () =>
    fetch(`${url}/api/v1/sesion`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: url },
      body: JSON.stringify({ correo: adminEmail, clave: password }),
    });
  // Tras recrear el contenedor puede quedar abierta una conexión con el anterior.
  const response = await send().catch(send);
  const body = (await response.json()) as { cuenta?: { rol: string; cambioPendiente: boolean } };
  return { status: response.status, account: body.cuenta };
}

/** Operación con sesión, como la haría la web. */
async function send(url: string, password: string, path: string, init: RequestInit = {}) {
  const login = await fetch(`${url}/api/v1/sesion`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: url },
    body: JSON.stringify({ correo: adminEmail, clave: password }),
  });
  assert.equal(login.status, 200);
  const cookie = login.headers.getSetCookie()[0]!.split(";")[0]!;
  return fetch(`${url}/api/v1${path}`, {
    ...init,
    headers: { ...(init.headers as Record<string, string>), Cookie: cookie, Origin: url },
  });
}

/** Una ruta ficticia cuyo original no cabe en una sola parte ni comprimido. */
const fictitiousRoute = () =>
  Buffer.from(gpx().replace("<trk>", `<!--${randomBytes(2 * 1024 * 1024).toString("base64")}--><trk>`));

const storedFiles = (env: NodeJS.ProcessEnv) =>
  sql(env, "SELECT archivo_id, numero, SHA2(datos, 256) FROM archivos_partes ORDER BY 1, 2");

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

  const database = { DB_PASSWORD: passwords.app, DB_ROOT_PASSWORD: passwords.root };
  const values = { ...database, ADMIN_EMAIL: adminEmail, ADMIN_PASSWORD: passwords.admin };

  step("Falta el primer administrador");
  const unmanaged = await project("sin-admin", database);
  const failed = run("docker", ["compose", "up", "-d", "--wait", "--wait-timeout", "60", "--no-build"], unmanaged.env);
  assert.notEqual(failed.status, 0, "La aplicación no debía quedar saludable");
  const complaint = logs(unmanaged.env);
  assert.match(complaint, /ADMIN_EMAIL/);
  assert.match(complaint, /ADMIN_PASSWORD/);
  compose(unmanaged.env, "down", "-v");

  const first = await project("uno", values);

  step("Primera instalación");
  up(first.env);
  const health = await fetch(`${first.url}/api/v1/health`);
  assert.equal(health.status, 200);
  assert.equal(((await health.json()) as { status: string }).status, "ok");
  assert.match(await (await fetch(first.url)).text(), /<title>TolochaTracks<\/title>/);
  const appId = compose(first.env, "ps", "-q", "app");
  assert.equal(must("docker", ["inspect", "-f", "{{.State.Health.Status}}", appId]), "healthy");
  const entered = await signIn(first.url, passwords.admin);
  assert.equal(entered.status, 200);
  assert.equal(entered.account?.rol, "administrador");
  assert.equal(entered.account?.cambioPendiente, true);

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

  step("Administrador retirado de la configuración");
  const without = readFileSync(first.envFile, "utf8").replace(/^ADMIN_(EMAIL|PASSWORD)=.*$/gm, "");
  writeFileSync(first.envFile, without);
  up(first.env);
  assert.equal((await signIn(first.url, passwords.admin)).status, 200);

  step("Recuperar un administrador");
  const recovery = must("sh", ["-euc", documented("recuperacion")], first.env);
  const temporary = recovery.match(/Contraseña temporal: (\S+)/)?.[1];
  assert.ok(temporary, "El comando no ha mostrado la contraseña temporal");
  const recovered = await signIn(first.url, temporary);
  assert.equal(recovered.status, 200);
  assert.equal(recovered.account?.cambioPendiente, true);
  assert.ok(!logs(first.env).includes(temporary), "La contraseña temporal está en los registros");

  step("Importar una ruta");
  const changed = await send(first.url, temporary, "/cuenta/clave", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ actual: temporary, nueva: passwords.chosen }),
  });
  assert.equal(changed.status, 204);
  const accessoryResponse = await send(first.url, passwords.chosen, "/accesorios", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      modelo: "Zapatillas ficticias",
      precioCentimos: 12000,
      adquirido: "2026-01-01",
      actividades: ["correr"],
    }),
  });
  assert.equal(accessoryResponse.status, 201);
  const accessory = (await accessoryResponse.json()) as { id: number };
  const original = fictitiousRoute();
  const imported = await send(first.url, passwords.chosen, "/importaciones", {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream" },
    body: original,
  });
  assert.equal(imported.status, 200);
  const [result] = ((await imported.json()) as { resultados: { estado: string; ruta: { id: number } }[] })
    .resultados;
  assert.equal(result?.estado, "importada");
  const statistics = async (url: string) => {
    const response = await send(url, passwords.chosen, `/rutas/${result.ruta.id}/estadisticas`);
    assert.equal(response.status, 200);
    return response.json();
  };
  const files = storedFiles(first.env);
  assert.ok(files.split("\n").length > 2, "El original debía ocupar varias partes");

  step("La ruta recibe el accesorio por defecto y suma en sus cifras");
  const importedDetail = (await statistics(first.url)) as {
    ruta: { accesorios: { id: number; automatico: boolean }[] };
    resumen: { distanciaMetros: number };
  };
  assert.deepEqual(
    importedDetail.ruta.accesorios.map(({ id, automatico }) => ({ id, automatico })),
    [{ id: accessory.id, automatico: true }],
  );
  const accessoryDetail = await send(
    first.url,
    passwords.chosen,
    `/accesorios/${accessory.id}`,
  );
  assert.equal(accessoryDetail.status, 200);
  const usage = (await accessoryDetail.json()) as {
    uso: { salidas: number; distanciaMetros: number; costePorSalidaCentimos: number };
  };
  assert.equal(usage.uso.salidas, 1);
  assert.equal(usage.uso.distanciaMetros, importedDetail.resumen.distanciaMetros);
  assert.equal(usage.uso.costePorSalidaCentimos, 12000);

  step("El registro muestra la importación");
  const registry = await send(first.url, passwords.chosen, "/registro?tipo=importacion");
  assert.equal(registry.status, 200);
  const { entradas } = (await registry.json()) as {
    entradas: { tipo: string; ruta: { id: number } | null }[];
  };
  assert.ok(
    entradas.some((entry) => entry.tipo === "importacion" && entry.ruta?.id === result.ruta.id),
    "La importación no aparece en el registro",
  );

  step("Listar la ruta y descargar su original");
  const listed = await send(first.url, passwords.chosen, "/rutas");
  assert.equal(listed.status, 200);
  const history = (await listed.json()) as { rutas: { id: number }[]; totales: { rutas: number } };
  assert.deepEqual(history.rutas.map((route) => route.id), [result.ruta.id]);
  assert.equal(history.totales.rutas, 1);
  const download = await send(first.url, passwords.chosen, `/rutas/${result.ruta.id}/original`);
  assert.equal(download.status, 200);
  assert.match(download.headers.get("Content-Disposition") ?? "", /^attachment; filename="[^"]+_original\.gpx"/);
  assert.ok(Buffer.from(await download.arrayBuffer()).equals(original), "El original descargado no es el subido");

  step("Estadísticas y récords");
  // La ruta ficticia del archivo es del 1 de mayo de 2026.
  const overview = await send(first.url, passwords.chosen, "/estadisticas?periodo=anual&fecha=2026-05-01");
  assert.equal(overview.status, 200);
  const year = (await overview.json()) as { totales: { rutas: number; distanciaMetros: number }; tramos: unknown[] };
  assert.equal(year.totales.rutas, 1);
  assert.ok(year.totales.distanciaMetros > 0);
  assert.equal(year.tramos.length, 12);
  const best = await send(first.url, passwords.chosen, "/estadisticas/records");
  assert.equal(best.status, 200);
  const records = (await best.json()) as { distancia: { ruta: { id: number } } | null };
  assert.equal(records.distancia?.ruta.id, result.ruta.id);

  step("Editar la ruta, enviarla a la papelera y restaurarla");
  const write = async (method: string, path: string, body: object) =>
    send(first.url, passwords.chosen, path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  const route = `/rutas/${result.ruta.id}`;
  const edited = await write("PATCH", route, { nombre: "Peñarroya ⛰️", notas: "Ficticia", etiquetas: ["Monte"] });
  assert.equal(edited.status, 200);
  const count = async () => {
    const response = await send(first.url, passwords.chosen, `/rutas?texto=${encodeURIComponent("peñarroya")}`);
    assert.equal(response.status, 200);
    return ((await response.json()) as { totales: { rutas: number } }).totales.rutas;
  };
  assert.equal((await write("POST", "/rutas/papelera", { rutas: [result.ruta.id] })).status, 204);
  assert.equal(await count(), 0);
  assert.equal((await send(first.url, passwords.chosen, `${route}/estadisticas`)).status, 404);
  assert.equal((await write("POST", "/papelera/restaurar", { rutas: [result.ruta.id] })).status, 204);
  assert.equal(await count(), 1);
  const figures = (await statistics(first.url)) as { ruta: { nombre: string; notas: string } };
  assert.equal(figures.ruta.nombre, "Peñarroya ⛰️");
  assert.equal(figures.ruta.notas, "Ficticia");

  step("Avatar y vista por defecto");
  const avatar = jpeg();
  const uploaded = await send(first.url, passwords.chosen, "/cuenta/avatar", {
    method: "PUT",
    headers: { "Content-Type": "image/jpeg" },
    body: new Uint8Array(avatar),
  });
  assert.equal(uploaded.status, 200);
  assert.equal((await write("PATCH", "/cuenta", { vistaRutas: "tarjetas" })).status, 200);
  const personal = async (url: string) => {
    const session = await send(url, passwords.chosen, "/sesion");
    const { cuenta } = (await session.json()) as { cuenta: { vistaRutas: string; avatarEn: string } };
    const image = await send(url, passwords.chosen, "/cuenta/avatar");
    assert.equal(image.status, 200);
    assert.ok(Buffer.from(await image.arrayBuffer()).equals(avatar), "El avatar no es el guardado");
    return { vistaRutas: cuenta.vistaRutas, avatarEn: cuenta.avatarEn };
  };
  const chosenSettings = await personal(first.url);
  assert.equal(chosenSettings.vistaRutas, "tarjetas");

  step("Copia y restauración");
  must("sh", ["-euc", documented("copia")], first.env);
  const second = await project("dos", values);
  up(second.env);
  must("sh", ["-euc", documented("restauracion")], second.env);
  assert.equal(read(second.env), "Peñarroya ⛰️🌲");
  assert.equal((await fetch(`${second.url}/api/v1/health`)).status, 200);
  assert.deepEqual(await statistics(second.url), figures);
  assert.equal(storedFiles(second.env), files);
  assert.deepEqual(await personal(second.url), chosenSettings);
  const accessories = async (url: string) => {
    const response = await send(url, passwords.chosen, "/accesorios");
    assert.equal(response.status, 200);
    return response.json();
  };
  assert.deepEqual(await accessories(second.url), await accessories(first.url));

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
