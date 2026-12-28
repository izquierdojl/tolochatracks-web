import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { planRelease, tagCommit } from "../release-plan.ts";
import { type Step, workflow } from "./yaml.ts";

const publish = workflow("publish");
const steps: Step[] = publish.jobs.publicar!.steps;
const preflight = publish.jobs.preflight!;
const indexOf = (match: (step: Step) => boolean) => {
  const index = steps.findIndex(match);
  expect(index).toBeGreaterThanOrEqual(0);
  return index;
};
const push = () => indexOf((s) => s.run?.includes("docker push") ?? false);
const tag = () => indexOf((s) => s.run?.includes("git push origin") ?? false);
const release = () => indexOf((s) => s.run?.includes("gh release create") ?? false);

const state = {
  version: "0.2.0",
  sha: "aaa",
  tagSha: undefined,
  hasRelease: false,
  latestPublished: "0.1.0",
};

describe("Publicación automática", () => {
  it("Fusión en main: publica 0.2.0 y latest con la misma imagen, etiqueta y release", () => {
    expect(publish.on.push?.branches).toEqual(["main"]);
    expect(planRelease(state)).toEqual({ version: "0.2.0", createTag: true, createRelease: true });
    expect(steps[push()]!.run).toContain('for tag in "$VERSION" latest');
    expect(steps[push()]!.run).toContain('docker tag tolochatracks:release "$IMAGE:$tag"');
    expect(tag()).toBeGreaterThan(push());
    expect(release()).toBeGreaterThan(tag());
  });

  it("Fallo antes de publicar: el arranque y el escaneo preceden a todo lo publicado", () => {
    const smoke = indexOf((s) => s.run === "npm run smoke");
    const scan = indexOf((s) => s.uses?.startsWith("aquasecurity/trivy-action") ?? false);

    expect(Math.max(smoke, scan)).toBeLessThan(push());
    // Ningún paso ignora fallos ni se ejecuta a pesar de ellos.
    for (const step of steps) {
      expect(step["continue-on-error"]).toBeUndefined();
      expect(step.if ?? "").not.toMatch(/always|failure|cancelled/);
    }
  });

  it("Repetir una publicación incompleta: solo se crea lo que falta", () => {
    const sameVersion = { ...state, latestPublished: "0.2.0" };
    expect(planRelease({ ...sameVersion, tagSha: "aaa" })).toMatchObject({ createTag: false, createRelease: true });
    expect(planRelease({ ...sameVersion, tagSha: "aaa", hasRelease: true })).toMatchObject({
      createTag: false,
      createRelease: false,
    });
  });

  it("Versión ya publicada desde otro commit: falla antes de construir la imagen", () => {
    expect(() => planRelease({ ...state, tagSha: "bbb" })).toThrow(/v0\.2\.0.*bbb/);
    const plan = indexOf((s) => s.run === "node scripts/release-plan.ts");
    expect(plan).toBeLessThan(indexOf((s) => s.run?.startsWith("docker build") ?? false));
  });

  it("Versión anterior a la publicada: falla antes de construir, indica ambas y no cambia latest", () => {
    expect(() =>
      planRelease({ ...state, version: "0.3.0", latestPublished: "0.4.0" }),
    ).toThrow(/0\.3\.0.*0\.4\.0/);
    const plan = indexOf((s) => s.run === "node scripts/release-plan.ts");
    expect(plan).toBeLessThan(indexOf((s) => s.run?.startsWith("docker build") ?? false));
    expect(steps[push()]!.run).toContain('for tag in "$VERSION" latest');
  });

  it("Relanzar a mano: publica el último commit de main con las mismas condiciones", () => {
    expect(publish.on.workflow_dispatch).toBeNull();
    expect(publish.on.push?.branches).toEqual(["main"]);
    expect(publish.jobs.publicar!.needs).toBe("preflight");
    expect(preflight.steps.some((s) => s.run?.startsWith("node scripts/wait-check.ts ci-ok"))).toBe(true);
  });

  it("Lanzamiento desde otra rama: falla sin construir ni publicar nada", () => {
    const guard = preflight.steps.findIndex((s) => s.if?.includes("refs/heads/main"));
    const wait = preflight.steps.findIndex((s) => s.run?.startsWith("node scripts/wait-check.ts"));
    expect(guard).toBeGreaterThan(-1);
    expect(preflight.steps[guard]!.if).toBe("github.ref != 'refs/heads/main'");
    expect(preflight.steps[guard]!.run).toContain("exit 1");
    expect(guard).toBeLessThan(wait);
    expect(publish.jobs.publicar!.needs).toBe("preflight");
  });

  it("Varias publicaciones en espera: ninguna se cancela por la llegada de otra", () => {
    expect(publish.concurrency).toEqual({ group: "publish", "cancel-in-progress": false, queue: "max" });
  });

  it("lee el commit de una etiqueta, también anotada", () => {
    const root = mkdtempSync(join(tmpdir(), "tt-tag-"));
    const git = (...args: string[]) =>
      execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.org", ...args], {
        cwd: root,
        encoding: "utf8",
      }).trim();
    try {
      git("init", "-q");
      git("commit", "-q", "--allow-empty", "-m", "x");
      git("tag", "-a", "v1.0.0", "-m", "v1");

      expect(tagCommit(root, "v1.0.0")).toBe(git("rev-parse", "HEAD"));
      expect(tagCommit(root, "v2.0.0")).toBeUndefined();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("Publicación condicionada a la comprobación", () => {
  it("Comprobación correcta: publicar depende de preflight, que espera a ci-ok hasta 20 minutos", () => {
    expect(publish.jobs.publicar!.needs).toBe("preflight");
    expect(publish.permissions).toEqual({ contents: "read" });
    expect(preflight.permissions).toEqual({ contents: "read", checks: "read" });
    expect(publish.jobs.publicar!.permissions).toEqual({ contents: "write", packages: "write" });
    const wait = preflight.steps.find((s) => s.run?.startsWith("node scripts/wait-check.ts"));
    expect(wait?.run).toBe('node scripts/wait-check.ts ci-ok "$GITHUB_SHA" 20');
    expect(wait?.env?.GH_TOKEN).toBe("${{ github.token }}");
  });
});
