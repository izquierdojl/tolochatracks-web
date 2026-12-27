// Sirve la web compilada con la aplicación real y una base de datos temporal en
// la MariaDB de pruebas (`npm run test:db:up`), que se borra al parar.
import { fileURLToPath } from "node:url";
import { temporaryDatabase, testAdmin } from "../apps/api/test/integration/helpers.ts";
import { createDatabase } from "../apps/api/src/db/database.ts";
import { migrations } from "../apps/api/src/db/migrations/index.ts";
import { createLogger } from "../apps/api/src/logger.ts";
import { start } from "../apps/api/src/start.ts";

const temp = await temporaryDatabase();
const port = Number(process.env.E2E_PORT);
const running = await start(
  {
    ...temp.config,
    host: "127.0.0.1",
    port,
    staticDir: fileURLToPath(new URL("../apps/web/dist", import.meta.url)),
  },
  migrations,
  createLogger(),
);

// El administrador de prueba entra sin tener que cambiar antes su contraseña.
const db = createDatabase(temp.config.db);
await db
  .updateTable("cuentas")
  .set({ clave_temporal: false })
  .where("correo", "=", testAdmin.email)
  .execute();
await db.destroy();

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  await running.stop();
  await temp.drop();
  process.exit(0);
}
process.on("SIGTERM", () => void stop());
process.on("SIGINT", () => void stop());
