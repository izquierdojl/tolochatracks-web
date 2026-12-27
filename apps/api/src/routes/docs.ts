import express, { type Router } from "express";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { buildOpenApi } from "../openapi.ts";
import type { RouteDefinition } from "./define.ts";

const swaggerDir = dirname(createRequire(import.meta.url).resolve("swagger-ui-dist/package.json"));

/** Sin CDN ni el validador en línea de Swagger: todo sale de este servidor. */
const page = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>API de TolochaTracks</title>
    <link rel="icon" href="data:," />
    <link rel="stylesheet" href="/api/v1/docs/assets/swagger-ui.css" />
  </head>
  <body>
    <div id="swagger-ui"></div>
    <script src="/api/v1/docs/assets/swagger-ui-bundle.js"></script>
    <script src="/api/v1/docs/init.js"></script>
  </body>
</html>
`;

const init = `window.ui = SwaggerUIBundle({
  url: "/api/v1/openapi.json",
  dom_id: "#swagger-ui",
  validatorUrl: null,
});
`;

const contentSecurityPolicy =
  "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'";

/** Archivos de la página de consulta: no son operaciones de la API. */
export function docsAssets(router: Router): void {
  router.use("/docs/assets", express.static(swaggerDir, { index: false }));
}

/** `allRoutes` se lee al pedir el documento, para incluir todo lo registrado. */
export function docsRoutes(version: string, allRoutes: () => RouteDefinition[]): RouteDefinition[] {
  return [
    {
      method: "get",
      path: "/openapi.json",
      summary: "Descripción OpenAPI de la API",
      access: "public",
      responses: { 200: { description: "Documento OpenAPI 3.1" } },
      handler: (_input, _req, res) => {
        res.json(buildOpenApi(version, allRoutes()));
      },
    },
    {
      method: "get",
      path: "/docs",
      summary: "Página de consulta de la API",
      access: "public",
      responses: { 200: { description: "Página HTML", contentType: "text/html" } },
      handler: (_input, _req, res) => {
        res.set("Content-Security-Policy", contentSecurityPolicy).type("html").send(page);
      },
    },
    {
      method: "get",
      path: "/docs/init.js",
      summary: "Arranque de la página de consulta",
      access: "public",
      responses: { 200: { description: "Programa", contentType: "text/javascript" } },
      handler: (_input, _req, res) => {
        res.type("js").send(init);
      },
    },
  ];
}
