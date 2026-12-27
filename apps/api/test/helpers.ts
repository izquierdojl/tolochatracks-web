import { z } from "zod";
import { type AppOptions, createApp } from "../src/app.ts";
import type { Database } from "../src/db/database.ts";
import { AppError } from "../src/errors.ts";
import type { Logger } from "../src/logger.ts";
import type { RouteDefinition } from "../src/routes/define.ts";

export function memoryLogger() {
  const lines: string[] = [];
  const logger: Logger = {
    info: (message) => lines.push(message),
    error: (message, error) =>
      lines.push(error instanceof Error ? `${message}: ${error.stack}` : message),
  };
  return { logger, lines };
}

export function testApp(overrides: Partial<AppOptions> = {}) {
  return createApp({
    version: "9.8.7",
    // Sin cookie de sesión nunca se consulta.
    db: {} as Database,
    checkDatabase: () => Promise.resolve(),
    logger: memoryLogger().logger,
    ...overrides,
  });
}

/** Operaciones de prueba para ejercitar la validación y los fallos internos. */
export const probeRoutes: RouteDefinition[] = [
  {
    method: "post",
    path: "/probe",
    summary: "Prueba de validación",
    access: "public",
    body: z.object({ name: z.string().min(1), age: z.number() }),
    responses: { 204: { description: "Correcto" } },
    handler: (_input, _req, res) => {
      res.status(204).end();
    },
  },
  {
    method: "get",
    path: "/boom",
    summary: "Fallo interno",
    access: "public",
    responses: {},
    handler: () => {
      throw new Error("SELECT * FROM users WHERE password = 'secreto-interno'");
    },
  },
  {
    method: "get",
    path: "/conflict",
    summary: "Error conocido",
    access: "public",
    responses: {},
    handler: () => {
      throw new AppError(409, "CONFLICT", "Ya existe");
    },
  },
];
