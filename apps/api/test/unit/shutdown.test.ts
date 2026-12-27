import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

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
});
