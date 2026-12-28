import { describe, expect, it } from "vitest";
import { evaluateRepo, REQUIRED_CHECKS, type RepoState } from "../repo-check.ts";

const correct: RepoState = {
  visibility: "public",
  defaultBranch: "dev",
  branches: ["dev", "main"],
  protection: {
    required_pull_request_reviews: {},
    required_status_checks: { contexts: REQUIRED_CHECKS },
    enforce_admins: { enabled: true },
    allow_force_pushes: { enabled: false },
    allow_deletions: { enabled: false },
  },
  alerts: true,
  securityUpdates: true,
};
const pending = (state: Partial<RepoState>) =>
  evaluateRepo({ ...correct, ...state }).filter((result) => !result.ok).map((result) => result.name);

describe("Comprobación del repositorio", () => {
  it("Consultar el repositorio: público, con main y dev, y dev predeterminada", () => {
    expect(pending({})).toEqual([]);
    expect(pending({ visibility: "private", branches: ["main"], defaultBranch: "main" })).toHaveLength(3);
  });

  it("Configuración de la protección: exige ci-ok, incluye a administradores e impide forzar y borrar", () => {
    expect(REQUIRED_CHECKS).toEqual(["ci-ok"]);
    expect(pending({})).toEqual([]);
    expect(pending({ protection: undefined })).toHaveLength(5);
    expect(
      pending({ protection: { ...correct.protection, required_status_checks: { contexts: ["calidad"] } } }),
    ).toHaveLength(1);
    expect(
      pending({
        protection: {
          ...correct.protection,
          required_status_checks: { contexts: ["calidad", "integracion", "navegador", "imagen", "version"] },
        },
      }),
    ).toEqual(["main exige la comprobación «ci-ok»"]);
  });

  it("Alertas de seguridad: las alertas y las actualizaciones deben estar activas", () => {
    expect(pending({ alerts: false, securityUpdates: false })).toHaveLength(2);
  });
});
