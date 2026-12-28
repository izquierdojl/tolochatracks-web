// Espera a que un check de un commit termine. Falla si termina mal o se agota el tiempo.
//   node scripts/wait-check.ts <nombre> <commit> <minutos>
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

export interface CheckRun {
  id?: number;
  name?: string;
  status: string;
  conclusion: string | null;
  started_at?: string;
}

export type Decision =
  | { state: "success" }
  | { state: "failure"; conclusion: string }
  | { state: "wait" };

export function decideCheck(run: CheckRun | undefined): Decision {
  if (!run || run.status !== "completed") return { state: "wait" };
  if (run.conclusion === "success") return { state: "success" };
  return { state: "failure", conclusion: run.conclusion ?? "sin resultado" };
}

export function latestCheckRun(runs: CheckRun[], name: string): CheckRun | undefined {
  return runs
    .filter((run) => run.name === name)
    .sort((a, b) => {
      const started = (b.started_at ?? "").localeCompare(a.started_at ?? "");
      return started || (b.id ?? 0) - (a.id ?? 0);
    })[0];
}

export function queryCheckRuns(repo: string, sha: string, name: string): CheckRun[] {
  const result = spawnSync(
    "gh",
    ["api", `repos/${repo}/commits/${sha}/check-runs?check_name=${encodeURIComponent(name)}&per_page=100`],
    { encoding: "utf8" },
  );
  if (result.status !== 0) throw new Error(result.stderr?.trim() || result.error?.message || "gh ha fallado");
  return (JSON.parse(result.stdout) as { check_runs?: CheckRun[] }).check_runs ?? [];
}

export interface WaitOptions {
  name: string;
  sha: string;
  minutes: number;
  query: (name: string, sha: string) => Promise<CheckRun | undefined> | CheckRun | undefined;
  sleep: (ms: number) => Promise<void> | void;
  now?: () => number;
  intervalMs?: number;
}

export async function waitForCheck({
  name,
  sha,
  minutes,
  query,
  sleep,
  now = Date.now,
  intervalMs = 10_000,
}: WaitOptions): Promise<CheckRun> {
  const started = now();
  const timeoutMs = minutes * 60_000;
  for (;;) {
    let run: CheckRun | undefined;
    let queryError = "";
    try {
      run = await query(name, sha);
    } catch (error) {
      // Puede ser puntual: se reintenta y solo se muestra si se agota la espera.
      queryError = `. Último error: ${error instanceof Error ? error.message : String(error)}`;
    }
    const decision = decideCheck(run);
    if (decision.state === "success") return run!;
    if (decision.state === "failure") {
      throw new Error(`La comprobación «${name}» de ${sha} ha terminado con resultado «${decision.conclusion}»`);
    }
    if (now() - started >= timeoutMs) {
      throw new Error(`Se agotó la espera de ${minutes} minutos para la comprobación «${name}» de ${sha}${queryError}`);
    }
    await sleep(intervalMs);
  }
}

export async function runCli(argv: string[] = process.argv.slice(2), env: NodeJS.ProcessEnv = process.env) {
  const [name, sha, minutesText] = argv;
  const minutes = Number(minutesText);
  if (!name || !sha || !minutesText || !Number.isFinite(minutes) || minutes <= 0) {
    throw new Error("Uso: node scripts/wait-check.ts <nombre> <commit> <minutos>");
  }
  const repo = env.GITHUB_REPOSITORY;
  if (!repo) throw new Error("Falta GITHUB_REPOSITORY");
  if (!env.GH_TOKEN) throw new Error("Falta GH_TOKEN");

  await waitForCheck({
    name,
    sha,
    minutes,
    query: (checkName, checkSha) => latestCheckRun(queryCheckRuns(repo, checkSha, checkName), checkName),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  runCli().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
