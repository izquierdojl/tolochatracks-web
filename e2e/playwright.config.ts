import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 3190);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./tests",
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    locale: "es-ES",
    // Ningún test contacta con otros dominios, tampoco si escapa a la interceptación.
    launchOptions: { args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"] },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "node server.ts",
    url: `${baseURL}/api/v1/health`,
    env: { E2E_PORT: String(port) },
    reuseExistingServer: false,
    // Sin señal, el proceso no podría borrar su base de datos temporal.
    gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
  },
});
