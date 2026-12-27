// Servidor con una operación lenta, para probar la parada con una señal real.
import { createLogger } from "../../src/logger.ts";
import { handleSignals, shutdown } from "../../src/shutdown.ts";
import { testApp } from "../helpers.ts";

const logger = createLogger();
const app = testApp({
  extraRoutes: [
    {
      method: "get",
      path: "/slow",
      access: "public",
      summary: "Lenta",
      responses: {},
      handler: async (_input, _req, res) => {
        process.stdout.write("REQUEST\n");
        await new Promise((resolve) => setTimeout(resolve, 500));
        res.json({ done: true });
      },
    },
  ],
});

const server = app.listen(0, "127.0.0.1", () => {
  const address = server.address();
  if (address && typeof address === "object") process.stdout.write(`PORT ${address.port}\n`);
});

handleSignals(
  () =>
    shutdown(
      server,
      async () => {
        process.stdout.write("CLOSED\n");
      },
      logger,
    ),
  logger,
);
