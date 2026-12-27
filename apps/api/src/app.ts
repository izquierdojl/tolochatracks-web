import express, { type Express, Router } from "express";
import { AttemptLimiter } from "./auth/attempts.ts";
import { readSessionId } from "./auth/cookie.ts";
import { findSession } from "./auth/sessions.ts";
import type { Database } from "./db/database.ts";
import { errorHandler, notFound } from "./errors.ts";
import type { Logger } from "./logger.ts";
import { accountRoutes } from "./routes/account.ts";
import { accountsRoutes } from "./routes/accounts.ts";
import { registerRoutes, type RouteDefinition } from "./routes/define.ts";
import { docsAssets, docsRoutes } from "./routes/docs.ts";
import { downloadRoutes } from "./routes/downloads.ts";
import { healthRoute } from "./routes/health.ts";
import { importRoutes } from "./routes/imports.ts";
import { overviewRoutes } from "./routes/overview.ts";
import { sessionRoutes } from "./routes/session.ts";
import { tagRoutesDefinitions } from "./routes/tags.ts";
import { trackRoutes } from "./routes/tracks.ts";
import { trashRoutes } from "./routes/trash.ts";
import { webRouter } from "./static.ts";

export interface AppOptions {
  version: string;
  db: Database;
  checkDatabase: () => Promise<void>;
  logger: Logger;
  staticDir?: string | undefined;
  healthTimeoutMs?: number;
  /** Proxies cuyas cabeceras se creen. Vacía: ninguno. */
  trustedProxies?: string[];
  allowInsecureHttp?: boolean;
  /** Reloj de sesiones, temporales e intentos; los tests lo sustituyen. */
  now?: () => Date;
  /** Operaciones añadidas a las propias; las usan los tests del contrato común. */
  extraRoutes?: RouteDefinition[];
}

export function createApp(options: AppOptions): Express {
  const app = express();
  app.disable("x-powered-by");
  if (options.trustedProxies?.length) app.set("trust proxy", options.trustedProxies);

  const { db } = options;
  const now = options.now ?? (() => new Date());
  const limiter = new AttemptLimiter({ now });

  const routes: RouteDefinition[] = [
    healthRoute({
      version: options.version,
      checkDatabase: options.checkDatabase,
      ...(options.healthTimeoutMs ? { timeoutMs: options.healthTimeoutMs } : {}),
    }),
    ...docsRoutes(options.version, () => routes),
    ...sessionRoutes({ db, limiter, now }),
    ...accountRoutes({ db, limiter, now }),
    ...accountsRoutes({ db, now }),
    ...importRoutes({ db, now }),
    ...trackRoutes({ db, now }),
    ...overviewRoutes({ db, now }),
    ...downloadRoutes({ db }),
    ...tagRoutesDefinitions({ db }),
    ...trashRoutes({ db, now }),
    ...(options.extraRoutes ?? []),
  ];

  const api = Router();
  registerRoutes(api, routes, {
    allowInsecureHttp: options.allowInsecureHttp ?? false,
    // Hoy solo la cookie: aquí se añadirán los tokens de la app.
    authenticate: async (req) => {
      const id = readSessionId(req);
      return id ? findSession(db, id, now()) : undefined;
    },
  });
  docsAssets(api);

  app.use("/api/v1", api);
  app.use("/api", notFound);
  if (options.staticDir) app.use(webRouter(options.staticDir));
  app.use(notFound);
  app.use(errorHandler(options.logger));

  // Para comprobar que toda operación publicada está documentada.
  app.locals.apiRouter = api;
  app.locals.routes = routes;
  return app;
}
