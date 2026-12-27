import express, { Router } from "express";
import { extname, join, resolve } from "node:path";

/** Sirve la web compilada. Se monta después de `/api`, que nunca llega aquí. */
export function webRouter(staticDir: string): Router {
  const root = resolve(staticDir);
  const router = Router();
  router.use(express.static(root));
  router.use((req, res, next) => {
    // Las direcciones internas las resuelve la web; un archivo que falta es un 404.
    if ((req.method !== "GET" && req.method !== "HEAD") || extname(req.path)) {
      next();
      return;
    }
    res.sendFile(join(root, "index.html"));
  });
  return router;
}
