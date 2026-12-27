import { describe, expect, it } from "vitest";
import { REQUIRED_CHECKS } from "../repo-check.ts";
import { type Step, workflow, yaml } from "./yaml.ts";

const minimal = workflow("ci");
const full = workflow("ci-main");
const runs = (steps: Step[]) => steps.map((s) => s.run ?? "");
const publishes = (steps: Step[]) =>
  steps.some((s) => /docker push|gh release/.test(s.run ?? "") || s.uses?.startsWith("docker/login-action"));
const allSteps = [...Object.values(minimal.jobs), ...Object.values(full.jobs)].flatMap((job) => job.steps);

describe("Comprobación mínima de integración", () => {
  it("Cambio correcto en dev: comprueba todo lo mínimo sin publicar ninguna imagen", () => {
    expect(minimal.on.push!.branches).toEqual(["dev"]);
    expect(minimal.on.pull_request!.branches).toContain("dev");
    expect(Object.keys(minimal.jobs)).toEqual(["calidad"]);
    expect(runs(minimal.jobs.calidad!.steps)).toEqual(
      expect.arrayContaining(["npm audit --omit=dev --audit-level=high", "npm run verify", "npm run build"]),
    );
    expect(publishes(minimal.jobs.calidad!.steps)).toBe(false);
  });

  it("Test fallido en dev: verify ejecuta los tests unitarios y ningún fallo se ignora", () => {
    const { scripts } = yaml<{ scripts: Record<string, string> }>("package.json");

    expect(scripts.verify).toContain("npm test");
    for (const step of allSteps) expect(step["continue-on-error"]).toBeUndefined();
  });
});

describe("Comprobación completa antes de publicar", () => {
  it("PR a main: se ejecutan las cinco comprobaciones obligatorias sin publicar", () => {
    expect(minimal.on.pull_request!.branches).toContain("main");
    expect(full.on).toEqual({ pull_request: { branches: ["main"] } });
    expect([...Object.keys(minimal.jobs), ...Object.keys(full.jobs)]).toEqual(REQUIRED_CHECKS);
    for (const job of Object.values(full.jobs)) expect(job.if).toBeUndefined();
    expect(publishes(allSteps)).toBe(false);
    expect(runs(full.jobs.integracion!.steps)).toContain("npm run test:integration");
    expect(runs(full.jobs.navegador!.steps)).toContain("npm run test:e2e");
    // La base de datos tiene que estar levantada antes de los tests de navegador.
    const browser = runs(full.jobs.navegador!.steps);
    expect(browser.indexOf("npm run test:db:up")).toBeGreaterThan(-1);
    expect(browser.indexOf("npm run test:db:up")).toBeLessThan(browser.indexOf("npm run test:e2e"));
    expect(runs(full.jobs.imagen!.steps)).toContain("npm run smoke");
    expect(runs(full.jobs.version!.steps)).toContain("npm run version:check");
  });

  it("Imagen vulnerable: falla con gravedad alta o crítica y corrección disponible", () => {
    for (const job of [full.jobs.imagen!, workflow("publish").jobs.publicar!]) {
      const scan = job.steps.find((s) => s.uses?.startsWith("aquasecurity/trivy-action"));

      expect(scan?.with).toMatchObject({ severity: "HIGH,CRITICAL", "ignore-unfixed": true, "exit-code": "1" });
    }
  });
});
