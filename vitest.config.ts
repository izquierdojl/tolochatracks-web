import { defineConfig } from "vitest/config";

/** De uno en uno: cambian el servidor de MariaDB o miden tiempos. */
const SERIAL = ["accessory-usage", "data", "downloads", "tracks"].map(
  (name) => `apps/api/test/integration/${name}.test.ts`,
);

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unit",
          include: ["apps/*/test/unit/**/*.test.ts", "scripts/test/**/*.test.ts"],
        },
      },
      {
        test: {
          name: "integration",
          include: ["apps/api/test/integration/**/*.test.ts"],
          exclude: SERIAL,
          // Cada test crea su base de datos. El tope cuida de la memoria y de MariaDB.
          maxWorkers: 4,
          sequence: { groupOrder: 1 },
          testTimeout: 30_000,
          hookTimeout: 30_000,
        },
      },
      {
        test: {
          name: "integration-serial",
          include: SERIAL,
          fileParallelism: false,
          sequence: { groupOrder: 2 },
          testTimeout: 30_000,
          hookTimeout: 30_000,
        },
      },
    ],
  },
});
