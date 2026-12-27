import { describe, expect, it } from "vitest";
import { createDatabase, pingDatabase } from "../../src/db/database.ts";
import { waitForDatabase } from "../../src/db/wait.ts";
import { memoryLogger } from "../helpers.ts";
import { server } from "./helpers.ts";

describe("Espera a la base de datos", () => {
  it.each([
    ["contraseña", { password: "clave-erronea-ficticia" }, "rechaza el usuario o la contraseña"],
    ["base de datos", { name: "tt_no_existe" }, "la base de datos no existe"],
  ])("MariaDB rechaza la conexión (%s errónea)", async (_case, override, reason) => {
    const config = { ...server, name: "mysql", ...override };
    const db = createDatabase(config);
    const { logger, lines } = memoryLogger();
    try {
      const failure = await waitForDatabase({
        host: config.host,
        port: config.port,
        ping: () => pingDatabase(db),
        logger,
        timeoutMs: 2000,
      }).catch((error: unknown) => error as Error);

      expect(failure?.message).toContain(reason);
      expect(lines.join("\n")).toContain(reason);
      expect(`${failure?.message}${lines.join()}`).not.toContain("clave-erronea-ficticia");
    } finally {
      await db.destroy();
    }
  });
});
