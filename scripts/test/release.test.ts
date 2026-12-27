import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { planRelease, tagCommit } from "../release-plan.ts";
import { type Step, workflow } from "./yaml.ts";

const publish = workflow("publish");
const steps: Step[] = publish.jobs.publicar!.steps;
const indexOf = (match: (step: Step) => boolean) => {
  const index = steps.findIndex(match);
  expect(index).toBeGreaterThanOrEqual(0);
  return index;
};
const push = () => indexOf((s) => s.run?.includes("docker push") ?? false);
const tag = () => indexOf((s) => s.run?.includes("git push origin") ?? false);
const release = () => indexOf((s) => s.run?.includes("gh release create") ?? false);

const state = { version: "0.2.0", sha: "aaa", tagSha: undefined, hasRelease: false };

describe("Publicación automática", () => {
  it("Fusión en main: publica 0.2.0 y latest con la misma imagen, etiqueta y release", () => {
    expect(publish.on).toEqual({ push: { branches: ["main"] } });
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
    expect(planRelease({ ...state, tagSha: "aaa" })).toMatchObject({ createTag: false, createRelease: true });
    expect(planRelease({ ...state, tagSha: "aaa", hasRelease: true })).toMatchObject({
      createTag: false,
      createRelease: false,
    });
  });

  it("Versión ya publicada desde otro commit: falla antes de construir la imagen", () => {
    expect(() => planRelease({ ...state, tagSha: "bbb" })).toThrow(/v0\.2\.0.*bbb/);
    const plan = indexOf((s) => s.run === "node scripts/release-plan.ts");
    expect(plan).toBeLessThan(indexOf((s) => s.run?.startsWith("docker build") ?? false));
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
