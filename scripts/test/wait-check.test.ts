import { describe, expect, it } from "vitest";
import { decideCheck, latestCheckRun, type CheckRun, waitForCheck } from "../wait-check.ts";

const run = (status: string, conclusion: string | null, extra: Partial<CheckRun> = {}): CheckRun => ({
  name: "ci-ok",
  status,
  conclusion,
  started_at: "2026-01-01T00:00:00Z",
  ...extra,
});

const clock = () => {
  let time = 0;
  const sleeps: number[] = [];
  return {
    now: () => time,
    sleeps,
    sleep: (ms: number) => {
      sleeps.push(ms);
      time += ms;
    },
  };
};

describe("Publicación condicionada a la comprobación", () => {
  it("Comprobación correcta: la publicación continúa cuando ci-ok termina bien", async () => {
    const timer = clock();
    const result = await waitForCheck({
      name: "ci-ok",
      sha: "aaa",
      minutes: 20,
      query: () => run("completed", "success"),
      sleep: timer.sleep,
      now: timer.now,
    });

    expect(result.conclusion).toBe("success");
    expect(timer.sleeps).toEqual([]);
  });

  it("Comprobación con error: falla e indica el resultado", async () => {
    const timer = clock();
    await expect(
      waitForCheck({
        name: "ci-ok",
        sha: "aaa",
        minutes: 20,
        query: () => run("completed", "failure"),
        sleep: timer.sleep,
        now: timer.now,
      }),
    ).rejects.toThrow(/ci-ok.*aaa.*failure/);
  });

  it("Comprobación sin terminar: espera de 10 en 10 segundos y falla al agotar los 20 minutos", async () => {
    const timer = clock();
    let attempts = 0;
    await expect(
      waitForCheck({
        name: "ci-ok",
        sha: "aaa",
        minutes: 20,
        query: () => {
          attempts++;
          return run("in_progress", null);
        },
        sleep: timer.sleep,
        now: timer.now,
      }),
    ).rejects.toThrow(/Se agotó la espera de 20 minutos/);

    expect(attempts).toBe(121);
    expect(timer.sleeps).toHaveLength(120);
    expect(timer.sleeps.every((ms) => ms === 10_000)).toBe(true);
  });

  it("Resultados skipped y cancelled: cualquier resultado distinto de success es un error", async () => {
    expect(decideCheck(run("completed", "skipped"))).toEqual({ state: "failure", conclusion: "skipped" });
    expect(decideCheck(run("completed", "cancelled"))).toEqual({ state: "failure", conclusion: "cancelled" });
    expect(decideCheck(run("completed", "neutral"))).toEqual({ state: "failure", conclusion: "neutral" });

    await expect(
      waitForCheck({
        name: "ci-ok",
        sha: "aaa",
        minutes: 20,
        query: () => run("completed", "cancelled"),
        sleep: () => undefined,
        now: () => 0,
      }),
    ).rejects.toThrow(/cancelled/);
  });

  it("Varios intentos: sigue esperando hasta que la comprobación termina bien", async () => {
    const timer = clock();
    const answers = [run("queued", null), run("in_progress", null), run("completed", "success")];
    let attempts = 0;
    const result = await waitForCheck({
      name: "ci-ok",
      sha: "aaa",
      minutes: 20,
      query: () => answers[attempts++]!,
      sleep: timer.sleep,
      now: timer.now,
    });

    expect(result.status).toBe("completed");
    expect(attempts).toBe(3);
    expect(timer.sleeps).toEqual([10_000, 10_000]);
  });

  it("Un fallo puntual de la consulta cuenta como sin datos y se reintenta", async () => {
    const timer = clock();
    let attempts = 0;
    const result = await waitForCheck({
      name: "ci-ok",
      sha: "aaa",
      minutes: 20,
      query: () => {
        attempts++;
        if (attempts === 1) throw new Error("fallo de red");
        return run("completed", "success");
      },
      sleep: timer.sleep,
      now: timer.now,
    });

    expect(result.conclusion).toBe("success");
    expect(attempts).toBe(2);
    expect(timer.sleeps).toEqual([10_000]);
  });

  it("Un fallo permanente de la consulta aparece al agotar la espera", async () => {
    const timer = clock();
    await expect(
      waitForCheck({
        name: "ci-ok",
        sha: "aaa",
        minutes: 1,
        query: () => {
          throw new Error("HTTP 403");
        },
        sleep: timer.sleep,
        now: timer.now,
      }),
    ).rejects.toThrow(/Se agotó la espera.*HTTP 403/);
  });

  it("Toma la comprobación más reciente del commit", () => {
    const runs = [
      run("completed", "failure", { id: 1, started_at: "2026-01-01T10:00:00Z" }),
      run("completed", "success", { id: 2, started_at: "2026-01-01T11:00:00Z" }),
      run("completed", "skipped", { id: 3, name: "otro", started_at: "2026-01-01T12:00:00Z" }),
    ];

    expect(latestCheckRun(runs, "ci-ok")).toMatchObject({ id: 2, conclusion: "success" });
  });
});
