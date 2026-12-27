// Decide qué falta por crear al publicar el commit actual. Falla, antes de
// construir nada, si la versión ya se publicó desde otro commit.
import { spawnSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export interface ReleaseState {
  version: string;
  sha: string;
  /** Commit al que apunta la etiqueta `vX.Y.Z`, si existe. */
  tagSha: string | undefined;
  hasRelease: boolean;
}

export function planRelease({ version, sha, tagSha, hasRelease }: ReleaseState) {
  if (tagSha && tagSha !== sha) {
    throw new Error(`La etiqueta v${version} ya existe en el commit ${tagSha}: sube la versión`);
  }
  return { version, createTag: !tagSha, createRelease: !hasRelease };
}

export function tagCommit(root: string, tag: string): string | undefined {
  const result = spawnSync("git", ["rev-parse", "--verify", "--quiet", `refs/tags/${tag}^{commit}`], {
    cwd: root,
    encoding: "utf8",
  });
  return result.status === 0 ? result.stdout.trim() : undefined;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const root = resolve(import.meta.dirname, "..");
  const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { version: string };
  const sha = process.env.GITHUB_SHA;
  if (!sha) throw new Error("Falta GITHUB_SHA");
  const plan = planRelease({
    version,
    sha,
    tagSha: tagCommit(root, `v${version}`),
    hasRelease: spawnSync("gh", ["release", "view", `v${version}`], { cwd: root }).status === 0,
  });
  const output = `version=${plan.version}\ncreate_tag=${plan.createTag}\ncreate_release=${plan.createRelease}\n`;
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, output);
  process.stdout.write(output);
}
