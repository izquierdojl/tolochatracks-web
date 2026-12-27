// Comprueba, sin modificar nada, las ramas, la protección de main y la
// seguridad del repositorio en GitHub. Requiere `gh` con sesión iniciada.
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

export const REQUIRED_CHECKS = ["calidad", "integracion", "navegador", "imagen", "version"];

export interface Protection {
  required_pull_request_reviews?: object;
  required_status_checks?: { contexts?: string[] };
  enforce_admins?: { enabled: boolean };
  allow_force_pushes?: { enabled: boolean };
  allow_deletions?: { enabled: boolean };
}

export interface RepoState {
  visibility: string;
  defaultBranch: string;
  branches: string[];
  protection: Protection | undefined;
  alerts: boolean;
  securityUpdates: boolean;
}

export function evaluateRepo(state: RepoState): { name: string; ok: boolean }[] {
  const { protection } = state;
  const contexts = protection?.required_status_checks?.contexts ?? [];
  return [
    { name: "El repositorio es público", ok: state.visibility === "public" },
    { name: "Existen las ramas main y dev", ok: ["main", "dev"].every((b) => state.branches.includes(b)) },
    { name: "La rama predeterminada es dev", ok: state.defaultBranch === "dev" },
    { name: "main exige PR", ok: !!protection?.required_pull_request_reviews },
    ...REQUIRED_CHECKS.map((check) => ({ name: `main exige la comprobación «${check}»`, ok: contexts.includes(check) })),
    { name: "La protección incluye a administradores", ok: protection?.enforce_admins?.enabled === true },
    { name: "main impide los envíos forzados", ok: protection?.allow_force_pushes?.enabled === false },
    { name: "main impide su borrado", ok: protection?.allow_deletions?.enabled === false },
    { name: "Alertas de dependencias activas", ok: state.alerts },
    { name: "Actualizaciones de seguridad activas", ok: state.securityUpdates },
  ];
}

/** `undefined` si GitHub responde 404; cualquier otro fallo detiene la comprobación. */
function get(path: string): string | undefined {
  const result = spawnSync("gh", ["api", path], { encoding: "utf8" });
  if (result.status === 0) return result.stdout;
  if (result.stderr?.includes("HTTP 404")) return undefined;
  throw new Error(`No se pudo consultar ${path}: ${result.stderr || result.error?.message}`);
}

function readRepo(repo: string): RepoState {
  const info = get(`repos/${repo}`);
  if (!info) throw new Error(`No existe el repositorio ${repo} o no hay acceso`);
  const { visibility, default_branch } = JSON.parse(info);
  const protection = get(`repos/${repo}/branches/main/protection`);
  const fixes = get(`repos/${repo}/automated-security-fixes`);
  return {
    visibility,
    defaultBranch: default_branch,
    branches: (JSON.parse(get(`repos/${repo}/branches?per_page=100`) ?? "[]") as { name: string }[]).map((b) => b.name),
    protection: protection ? JSON.parse(protection) : undefined,
    alerts: get(`repos/${repo}/vulnerability-alerts`) !== undefined,
    securityUpdates: fixes ? JSON.parse(fixes).enabled === true : false,
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const results = evaluateRepo(readRepo(process.env.GITHUB_REPOSITORY ?? "izquierdojl/tolochatracks-web"));
  for (const { name, ok } of results) console.log(`${ok ? "bien     " : "PENDIENTE"} ${name}`);
  if (results.some((result) => !result.ok)) process.exitCode = 1;
}
