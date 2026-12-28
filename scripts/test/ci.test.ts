import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { type Step, workflow, yaml } from "./yaml.ts";

const ci = workflow("ci");
const publish = workflow("publish");
const dependabot = workflow("dependabot-auto-merge");
const checks = ["calidad", "integracion", "navegador", "imagen", "version"];
const job = (name: string) => ci.jobs[name]!;
const runs = (steps: Step[]) => steps.map((s) => s.run ?? "");
const publishes = (steps: Step[]) =>
  steps.some((s) => /docker push|gh release/.test(s.run ?? "") || s.uses?.startsWith("docker/login-action"));
const allSteps = [ci, publish, dependabot].flatMap((w) =>
  Object.values(w.jobs).flatMap((j) => j.steps),
);

const summary = job("ci-ok");
const summaryStep = summary.steps.find((step) => step.run?.includes("for job in $REQUIRED"))!;
const summarize = (required: string, results: string) =>
  spawnSync("bash", ["-c", summaryStep.run!], {
    env: { ...process.env, REQUIRED: required, RESULTS: results },
    encoding: "utf8",
  });

describe("Comprobación mínima de integración", () => {
  it("Cambio correcto en dev: comprueba todo lo mínimo sin publicar ninguna imagen", () => {
    expect(ci.on.push?.branches).toEqual(["dev", "main"]);
    expect(ci.on.pull_request?.branches).toEqual(["dev", "main"]);
    expect(job("calidad").if).toBeUndefined();
    expect(runs(job("calidad").steps)).toEqual(
      expect.arrayContaining(["npm audit --omit=dev --audit-level=high", "npm run verify", "npm run build"]),
    );
    expect(publishes(Object.values(ci.jobs).flatMap((j) => j.steps))).toBe(false);
  });

  it("Test fallido en dev: verify ejecuta los tests unitarios y ningún fallo se ignora", () => {
    const { scripts } = yaml<{ scripts: Record<string, string> }>("package.json");

    expect(scripts.verify).toContain("npm test");
    for (const step of allSteps) expect(step["continue-on-error"]).toBeUndefined();
  });
});

describe("Comprobación completa antes de publicar", () => {
  it("PR a main: se ejecutan las cinco comprobaciones obligatorias sin publicar", () => {
    expect(ci.on.pull_request?.branches).toContain("main");
    expect(Object.keys(ci.jobs)).toEqual([...checks, "ci-ok"]);
    expect(job("calidad").if).toBeUndefined();
    expect(job("integracion").if).toBe(
      "github.base_ref == 'main' || github.ref == 'refs/heads/main' || github.event.pull_request.user.login == 'dependabot[bot]'",
    );
    expect(job("navegador").if).toBe(job("integracion").if);
    expect(job("imagen").if).toBe("github.base_ref == 'main'");
    expect(job("version").if).toBe("github.base_ref == 'main'");
    expect(publishes(Object.values(ci.jobs).flatMap((j) => j.steps))).toBe(false);
    expect(runs(job("integracion").steps)).toContain("npm run test:integration");
    expect(runs(job("navegador").steps)).toContain("npm run test:e2e");
    // La base de datos tiene que estar levantada antes de los tests de navegador.
    const browser = runs(job("navegador").steps);
    expect(browser.indexOf("npm run test:db:up")).toBeGreaterThan(-1);
    expect(browser.indexOf("npm run test:db:up")).toBeLessThan(browser.indexOf("npm run test:e2e"));
    expect(runs(job("imagen").steps)).toContain("npm run smoke");
    expect(runs(job("version").steps)).toContain("npm run version:check");
  });

  it("Imagen vulnerable: falla con gravedad alta o crítica y corrección disponible", () => {
    for (const scanned of [job("imagen"), workflow("publish").jobs.publicar!]) {
      const scan = scanned.steps.find((s) => s.uses?.startsWith("aquasecurity/trivy-action"));

      expect(scan?.with).toMatchObject({ severity: "HIGH,CRITICAL", "ignore-unfixed": true, "exit-code": "1" });
    }
  });

  it("Commit fusionado: se ejecutan las comprobaciones sobre el commit resultante y ci-ok recoge su resultado", () => {
    expect(ci.on.push?.branches).toContain("main");
    expect(job("calidad").if).toBeUndefined();
    for (const name of ["integracion", "navegador"]) expect(job(name).if).toContain("github.ref == 'refs/heads/main'");
    expect(job("imagen").if).toBe("github.base_ref == 'main'");
    expect(job("version").if).toBe("github.base_ref == 'main'");
    expect(summary.needs).toEqual(checks);
    expect(summary.if).toBe("always()");
    expect(summary.env?.RESULTS).toContain("needs.calidad.result");
    expect(summary.env?.REQUIRED).toContain("github.ref == 'refs/heads/main'");
    const result = summarize(
      "calidad integracion navegador",
      "calidad=success integracion=success navegador=success imagen=skipped version=skipped",
    );
    expect(result.status).toBe(0);
  });

  it("Dos fusiones seguidas: cada commit de main conserva su comprobación sin cancelar la anterior", () => {
    expect(ci.concurrency?.group).toBe(
      "ci-${{ github.event_name }}-${{ github.ref == 'refs/heads/main' && github.sha || github.ref }}",
    );
    expect(ci.concurrency?.["cancel-in-progress"]).toBe("${{ github.ref != 'refs/heads/main' }}");
  });
});

describe("Resultado único de la comprobación", () => {
  it("Todas las comprobaciones correctas: ci-ok termina correctamente si lo hacen las cinco", () => {
    expect(summary.name).toBe(
      "${{ (github.base_ref == 'main' || github.ref == 'refs/heads/main') && 'ci-ok' || 'ci-dev-ok' }}",
    );
    expect(summary.needs).toEqual(checks);
    expect(summary.env?.REQUIRED).toContain("github.base_ref == 'main' && 'calidad integracion navegador imagen version'");
    const result = summarize(
      "calidad integracion navegador imagen version",
      "calidad=success integracion=success navegador=success imagen=success version=success",
    );
    expect(result.status).toBe(0);
  });

  it("Comprobación fallida, cancelada u omitida: el resultado único termina con error y la nombra", () => {
    const required = "calidad integracion navegador imagen version";
    for (const outcome of ["failure", "cancelled", "skipped"]) {
      const result = summarize(
        required,
        `calidad=success integracion=success navegador=success imagen=${outcome} version=success`,
      );
      expect(result.status).not.toBe(0);
      expect(`${result.stdout}${result.stderr}`).toContain("imagen");
    }
    const missing = summarize(
      required,
      "calidad=success integracion=success navegador=success version=success",
    );
    expect(missing.status).not.toBe(0);
    expect(`${missing.stdout}${missing.stderr}`).toContain("imagen");
  });

  it("Resultado de dev: se llama ci-dev-ok y solo exige calidad", () => {
    expect(summary.name).toContain("&& 'ci-ok' || 'ci-dev-ok'");
    expect(summary.env?.REQUIRED).toContain("|| 'calidad'");
    const result = summarize(
      "calidad",
      "calidad=success integracion=skipped navegador=skipped imagen=skipped version=skipped",
    );
    expect(result.status).toBe(0);
  });
});
