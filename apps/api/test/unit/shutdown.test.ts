import { spawn } from "node:child_process";
import { once } from "node:events";
import { type AddressInfo, createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const entry = fileURLToPath(new URL("../../src/index.ts", import.meta.url));
const fixture = fileURLToPath(new URL("../fixtures/slow-server.ts", import.meta.url));

describe("Parada ordenada", () => {
  it("Parada con una petición en curso: responde y el proceso termina sin error", async () => {
    const child = spawn(process.execPath, [fixture], { stdio: ["ignore", "pipe", "inherit"] });
    let output = "";
    const waitFor = (pattern: RegExp) =>
      new Promise<RegExpMatchArray>((resolve) => {
        const check = () => {
          const match = output.match(pattern);
          if (match) resolve(match);
          else child.stdout.once("data", check);
        };
        check();
      });
    child.stdout.on("data", (chunk) => (output += String(chunk)));
    const exited = once(child, "exit");

    try {
      const [, port] = await waitFor(/PORT (\d+)/);
      const response = fetch(`http://127.0.0.1:${port}/api/v1/slow`);
      await waitFor(/REQUEST/);
      const started = Date.now();
      child.kill("SIGTERM");

      const res = await response;
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ done: true });
      const [code] = await exited;
      expect(code).toBe(0);
      expect(Date.now() - started).toBeLessThan(10_000);
      expect(output).toContain("CLOSED");
    } finally {
      child.kill("SIGKILL");
    }
  }, 20_000);

  it.each(["SIGTERM", "SIGINT"] as const)(
    "Parada durante el arranque (%s): deja de esperar a MariaDB y termina sin error",
    async (signal) => {
      // Acepta la conexión y calla, como una MariaDB que aún no está lista.
      const silent = createServer(() => {}).listen(0, "127.0.0.1");
      await once(silent, "listening");
      const child = spawn(process.execPath, [entry], {
        stdio: ["ignore", "pipe", "pipe"],
        env: {
          PATH: process.env.PATH,
          DB_HOST: "127.0.0.1",
          DB_PORT: String((silent.address() as AddressInfo).port),
          DB_NAME: "tt",
          DB_USER: "tt",
          DB_PASSWORD: "tt",
        },
      });
      let errors = "";
      child.stderr.on("data", (chunk) => (errors += String(chunk)));
      const exited = once(child, "exit");

      try {
        await once(child.stdout, "data"); // «Esperando a MariaDB…»
        const started = Date.now();
        child.kill(signal);

        expect(await exited).toEqual([0, null]);
        expect(Date.now() - started).toBeLessThan(5_000);
        expect(errors).toBe("");
      } finally {
        child.kill("SIGKILL");
        silent.close();
      }
    },
    20_000,
  );
});
