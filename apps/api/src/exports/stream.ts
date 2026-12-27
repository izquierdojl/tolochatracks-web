import type { ServerResponse } from "node:http";
import { setImmediate } from "node:timers/promises";

/** Hasta que se vacíe el búfer o el cliente se vaya. */
const drained = (res: ServerResponse) =>
  new Promise<void>((resolve) => {
    const done = () => {
      res.off("drain", done);
      res.off("close", done);
      resolve();
    };
    res.on("drain", done);
    res.on("close", done);
  });

/**
 * Escribe los bloques al ritmo del cliente, cediendo el turno entre uno y otro.
 * Si el cliente se va, no genera los que faltan.
 */
export async function writeBlocks(res: ServerResponse, blocks: Iterable<string>): Promise<void> {
  for (const block of blocks) {
    if (res.destroyed) return;
    if (!res.write(block) && !res.destroyed) await drained(res);
    await setImmediate();
  }
  res.end();
}
