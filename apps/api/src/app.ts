import express, { type Express, Router } from "express";
import { errorHandler, notFound } from "./errors.ts";
import type { Logger } from "./logger.ts";
import { registerRoutes, type RouteDefinition } from "./routes/define.ts";
import { docsAssets, docsRoutes } from "./routes/docs.ts";
import { healthRoute } from "./routes/health.ts";
import { webRouter } from "./static.ts";

export interface AppOptions {
  version: string;
  checkDatabase: () => Promise<void>;
  logger: Logger;
  staticDir?: string | undefined;
  healthTimeoutMs?: number;
  /** Operaciones añadidas a las propias; las usan los tests del contrato común. */
  extraRoutes?: RouteDefinition[];
}

export function createApp(options: AppOptions): Express {
  const app = express();
  app.disable("x-powered-by");

  const routes: RouteDefinition[] = [
    healthRoute({
      version: options.version,
      checkDatabase: options.checkDatabase,
      ...(options.healthTimeoutMs ? { timeoutMs: options.healthTimeoutMs } : {}),
    }),
    ...docsRoutes(options.version, () => routes),
    ...(options.extraRoutes ?? []),
  ];

  const api = Router();
  api.use(express.json());
  registerRoutes(api, routes);
  docsAssets(api);

  app.use("/api/v1", api);
  app.use("/api", notFound);
  if (options.staticDir) app.use(webRouter(options.staticDir));
  app.use(notFound);
  app.use(errorHandler(options.logger));

  // Para comprobar que toda operación publicada está documentada.
  app.locals.apiRouter = api;
  return app;
}
