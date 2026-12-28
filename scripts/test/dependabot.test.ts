import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { workflow, yaml } from "./yaml.ts";

interface Update {
  "package-ecosystem": string;
  "target-branch"?: string;
  schedule: Record<string, string>;
  ignore?: { "dependency-name": string; "update-types": string[] }[];
}

const { updates } = yaml<{ updates: Update[] }>(".github/dependabot.yml");
const ignored = (ecosystem: string, name: string) =>
  updates.find((u) => u["package-ecosystem"] === ecosystem)?.ignore?.find((i) => i["dependency-name"] === name)?.[
    "update-types"
  ];

describe("Actualización semanal de dependencias", () => {
  it("Configuración semanal: npm, Actions y Docker, con PR a la rama predeterminada", () => {
    expect(updates.map((u) => u["package-ecosystem"])).toEqual(["npm", "github-actions", "docker", "docker-compose"]);
    for (const update of updates) {
      expect(update.schedule).toEqual({ interval: "weekly", day: "monday", time: "06:00", timezone: "Europe/Madrid" });
      expect(update["target-branch"]).toBeUndefined();
    }
  });

  it("Versiones LTS: no propone otra línea de Node ni de MariaDB", () => {
    expect(ignored("docker", "node")).toEqual(["version-update:semver-major"]);
    expect(ignored("npm", "@types/node")).toEqual(["version-update:semver-major"]);
    expect(ignored("docker-compose", "mariadb")).toEqual([
      "version-update:semver-major",
      "version-update:semver-minor",
    ]);
  });
});

const autoMerge = workflow("dependabot-auto-merge");
const mergeJob = autoMerge.jobs.fusionar!;
const mergeSteps = mergeJob.steps;
const stepIndex = (match: (step: (typeof mergeSteps)[number]) => boolean) => {
  const index = mergeSteps.findIndex(match);
  expect(index).toBeGreaterThanOrEqual(0);
  return index;
};
const metadata = mergeSteps.find((step) => step.id === "metadata")!;
const checkout = mergeSteps.find((step) => step.uses?.startsWith("actions/checkout"))!;
const wait = mergeSteps.find((step) => step.run?.startsWith("node scripts/wait-check.ts"))!;
const merge = mergeSteps.find((step) => step.run?.startsWith("gh pr merge"))!;
const allowed = (condition: string | undefined) =>
  (condition ?? "").replace(/\s+/g, " ").trim() ===
  "steps.metadata.outputs.package-ecosystem == 'npm_and_yarn' && !contains(steps.metadata.outputs.updated-dependencies-json, '\"updateType\":\"\"') && (steps.metadata.outputs.update-type == 'version-update:semver-minor' || steps.metadata.outputs.update-type == 'version-update:semver-patch')";

describe("Fusión automática de dependencias", () => {
  it("Actualización menor de npm: se fusiona en dev si pasan calidad, MariaDB y navegador", () => {
    expect(autoMerge.on.pull_request?.types).toEqual(["opened", "reopened", "synchronize"]);
    expect(metadata.uses).toBe("dependabot/fetch-metadata@v3");
    expect(allowed(checkout.if)).toBe(true);
    expect(allowed(wait.if)).toBe(true);
    expect(wait.run).toBe('node scripts/wait-check.ts ci-dev-ok "$HEAD_SHA" 30');
    expect(merge.run).toBe('gh pr merge --squash --match-head-commit "$HEAD_SHA" "$PR_URL"');
    expect(stepIndex((step) => step === wait)).toBeLessThan(stepIndex((step) => step === merge));
    expect(mergeSteps.some((step) => step.uses?.startsWith("actions/setup-node"))).toBe(true);
    expect(mergeSteps.some((step) => step.run?.includes("npm ci"))).toBe(false);
    expect(checkout.with).toMatchObject({ ref: "dev", "persist-credentials": false });
    expect(JSON.stringify(checkout.with)).not.toMatch(/head_ref|pull_request\.head/);
  });

  it("Comprobación fallida en una actualización: el PR queda abierto", () => {
    // ci-dev-ok exige a Dependabot las tres comprobaciones, no solo calidad.
    const required = workflow("ci").jobs["ci-ok"]!.env!.REQUIRED!.replace(/\s+/g, " ");
    expect(required).toContain(
      "|| (github.ref == 'refs/heads/main' || github.event.pull_request.user.login == 'dependabot[bot]') && 'calidad integracion navegador' ||",
    );
    for (const step of mergeSteps) expect(step["continue-on-error"]).toBeUndefined();
    expect(merge.if ?? "").not.toMatch(/always|failure|cancelled/);
    expect(stepIndex((step) => step === wait)).toBeLessThan(stepIndex((step) => step === merge));
  });

  it("Actualización que requiere revisión: mayor, sin tipo o de Actions, Docker o MariaDB queda abierta", () => {
    for (const step of [checkout, wait, merge]) expect(allowed(step.if)).toBe(true);
    for (const step of [checkout, wait, merge]) expect(step.if).not.toContain("semver-major");
    expect(mergeJob.if).toBe(
      "github.event.pull_request.user.login == 'dependabot[bot]' && github.base_ref == 'dev'",
    );
  });

  it("PR de una persona: no se fusiona automáticamente", () => {
    expect(mergeJob.if).toContain("github.event.pull_request.user.login == 'dependabot[bot]'");
    expect(mergeJob.if).toContain("github.base_ref == 'dev'");
  });

  it("Commits ajenos a Dependabot: el PR queda abierto", () => {
    const authors = mergeSteps.find((step) => step.run?.includes("/commits"))!;
    expect(authors.if).toBeUndefined();
    expect(stepIndex((step) => step === authors)).toBeLessThan(stepIndex((step) => step === merge));
    expect(authors.run).toContain(
      'select(.author.login != "dependabot[bot]" or .commit.verification.verified != true)',
    );
    // Actions ejecuta los pasos con `bash -e`. Se sustituye gh por su respuesta.
    const check = (gh: string) =>
      spawnSync("bash", ["-e", "-c", `gh() { ${gh}; }\n${authors.run}`], {
        env: { ...process.env, GITHUB_REPOSITORY: "a/b", PR_NUMBER: "1" },
      }).status;
    expect(check("true")).toBe(0);
    expect(check("echo abc123")).not.toBe(0);
    expect(check("return 1")).not.toBe(0);
  });

  it("Cambios durante la espera: no se fusiona con el resultado del commit anterior", () => {
    expect(autoMerge.concurrency).toEqual({
      group: "dependabot-auto-merge-${{ github.event.pull_request.number }}",
      "cancel-in-progress": true,
    });
    expect(autoMerge.on.pull_request?.types).toContain("synchronize");
    expect(wait.env?.HEAD_SHA).toBe("${{ github.event.pull_request.head.sha }}");
    expect(merge.env?.HEAD_SHA).toBe("${{ github.event.pull_request.head.sha }}");
    expect(merge.run).toContain('--match-head-commit "$HEAD_SHA"');
  });
});
