import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseUnavailableError, waitForDatabase } from "../../src/db/wait.ts";
import { memoryLogger } from "../helpers.ts";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const target = { host: "db.local", port: 3306 };

describe("Espera a la base de datos", () => {
  it("MariaDB tarda en arrancar: continúa sin intervención antes de 60 segundos", async () => {
    let available = false;
    setTimeout(() => (available = true), 55_000);
    const ping = vi.fn(async () => {
      if (!available) throw new Error("ECONNREFUSED");
    });
    let done = false;
    const waiting = waitForDatabase({ ...target, ping, logger: memoryLogger().logger }).then(
      () => (done = true),
    );

    await vi.advanceTimersByTimeAsync(54_000);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(2_000);
    await waiting;
    expect(done).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([
    ["rechaza la conexión", () => Promise.reject(new Error("denegado para s3creta"))],
    ["no contesta", () => new Promise<void>(() => {})],
  ])(
    "MariaDB no responde (%s): error a los 60 segundos con servidor y puerto",
    async (_case, ping) => {
      const { logger, lines } = memoryLogger();
      let failure: unknown;
      const waiting = waitForDatabase({ ...target, ping, logger }).catch((e) => (failure = e));

      await vi.advanceTimersByTimeAsync(59_999);
      expect(failure).toBeUndefined();
      await vi.advanceTimersByTimeAsync(1);
      await waiting;

      expect(failure).toBeInstanceOf(DatabaseUnavailableError);
      expect((failure as Error).message).toContain("db.local:3306");
      expect((failure as Error).message + lines.join()).not.toContain("s3creta");
    },
  );

  it.each([
    ["ER_ACCESS_DENIED_ERROR", "rechaza el usuario o la contraseña"],
    ["ER_DBACCESS_DENIED_ERROR", "no tiene permiso sobre la base de datos"],
    ["ER_BAD_DB_ERROR", "la base de datos no existe"],
    ["ECONNREFUSED", "nada atiende"],
    ["ENOTFOUND", "no se encuentra el servidor"],
    ["ER_OTRO", "código ER_OTRO"],
  ])("MariaDB rechaza la conexión (%s): el registro y el error dicen por qué", async (code, text) => {
    const { logger, lines } = memoryLogger();
    const ping = () => Promise.reject(Object.assign(new Error("Access denied s3creta"), { code }));
    const waiting = waitForDatabase({ ...target, ping, logger }).catch((e: unknown) => e);

    await vi.advanceTimersByTimeAsync(60_000);
    const failure = (await waiting) as Error;

    expect(failure.message).toContain(text);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain(text);
    expect(failure.message + lines.join()).not.toContain("s3creta");
  });

  it.each([
    ["entre dos intentos", () => Promise.reject(new Error("ECONNREFUSED"))],
    ["durante un intento", () => new Promise<void>(() => {})],
  ])("se cancela al momento %s, sin dejar temporizadores", async (_case, ping) => {
    const abort = new AbortController();
    const waiting = waitForDatabase({
      ...target,
      ping,
      logger: memoryLogger().logger,
      signal: abort.signal,
    }).catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(500);

    abort.abort();

    expect(await waiting).toBe(abort.signal.reason);
    expect(vi.getTimerCount()).toBe(0);
  });
});
