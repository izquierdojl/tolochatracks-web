import { describe, expect, it } from "vitest";
import { yaml } from "./yaml.ts";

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
