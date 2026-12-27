import { connect, createServer, type Server, type Socket } from "node:net";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrations } from "../../src/db/migrations/index.ts";
import { type Running, start } from "../../src/start.ts";
import { memoryLogger } from "../helpers.ts";
import { server, type TemporaryDatabase, temporaryDatabase } from "./helpers.ts";

/** Intermediario TCP hacia MariaDB: permite cortar y devolver el servicio. */
let proxy: Server;
let mode: "up" | "refused" | "silent" = "up";
const sockets = new Set<Socket>();

function cut(next: typeof mode) {
  mode = next;
  for (const socket of sockets) socket.destroy();
  sockets.clear();
}

let temp: TemporaryDatabase;
let running: Running;

beforeAll(async () => {
  proxy = createServer((client) => {
    client.on("error", () => {});
    sockets.add(client);
    if (mode === "refused") client.destroy();
    if (mode !== "up") return;
    const upstream = connect(server.port, server.host);
    upstream.on("error", () => client.destroy());
    client.on("close", () => upstream.destroy());
    client.pipe(upstream).pipe(client);
  });
  await new Promise<void>((resolve) => proxy.listen(0, "127.0.0.1", resolve));
  const { port } = proxy.address() as { port: number };

  temp = await temporaryDatabase();
  running = await start(
    { ...temp.config, db: { ...temp.config.db, host: "127.0.0.1", port } },
    migrations,
    memoryLogger().logger,
  );
});

afterAll(async () => {
  await running.stop();
  cut("refused");
  proxy.close();
  await temp.drop();
});

const health = () => request(running.server).get("/api/v1/health");

describe("Estado del servicio con MariaDB real", () => {
  it.each(["refused", "silent"] as const)(
    "Base de datos caída y Base de datos recuperada (%s)",
    async (failure) => {
      expect((await health()).status).toBe(200);

      cut(failure);
      const started = Date.now();
      const down = await health();
      expect(Date.now() - started).toBeLessThan(5000);
      expect(down.status).toBe(503);
      expect(down.body.status).toBe("degraded");

      cut("up");
      await expect.poll(async () => (await health()).status, { timeout: 15_000 }).toBe(200);
    },
  );
});
