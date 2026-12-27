// Sirve la web compilada con la API real y una base de datos simulada.
import { fileURLToPath } from "node:url";
import { createApp } from "../apps/api/src/app.ts";
import { createLogger } from "../apps/api/src/logger.ts";

const app = createApp({
  version: "0.0.0-e2e",
  checkDatabase: () => Promise.resolve(),
  logger: createLogger(),
  staticDir: fileURLToPath(new URL("../apps/web/dist", import.meta.url)),
});

app.listen(Number(process.env.E2E_PORT), "127.0.0.1");
