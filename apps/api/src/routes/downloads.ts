import type { Response } from "express";
import type { z } from "zod";
import type { ActivityBackground } from "../activity/background.ts";
import { actorOf } from "../activity/client.ts";
import type { Database } from "../db/database.ts";
import { baseName } from "../exports/filename.ts";
import { gpxBlocks } from "../exports/gpx.ts";
import { jsonBlocks } from "../exports/json.ts";
import { type ExportedRoute, routeIdentifier } from "../exports/model.ts";
import { writeBlocks } from "../exports/stream.ts";
import { loadFile } from "../imports/files.ts";
import { routeTags } from "../tags/tags.ts";
import { loadRoute, loadTrace } from "../tracks/statistics.ts";
import type { RouteDefinition } from "./define.ts";
import { routeParams } from "./fields.ts";

const TYPES = { gpx: "application/gpx+xml", json: "application/json" };

/** Como adjunto y sin que el navegador adivine otro tipo. */
function attachment(res: Response, type: keyof typeof TYPES, name: string) {
  res.setHeader("Content-Type", TYPES[type]);
  res.setHeader("Content-Disposition", `attachment; filename="${name}.${type}"`);
  res.setHeader("X-Content-Type-Options", "nosniff");
}

export function downloadRoutes({
  db,
  now,
  background,
}: {
  db: Database;
  now: () => Date;
  background: ActivityBackground;
}): RouteDefinition[] {
  async function exported(accountId: number, id: number) {
    const route = await loadRoute(db, accountId, id);
    const trace = await loadTrace(db, accountId, route);
    const data: ExportedRoute = {
      appId: route.app_id,
      name: route.nombre,
      notes: route.notas,
      tags: (await routeTags(db, accountId, id)).map((tag) => tag.nombre),
      activity: route.actividad,
      start: trace.start,
      end: trace.end,
      activeTimeMs: route.tiempo_activo_ms,
      points: trace.points,
    };
    return { route, data };
  }

  /** Un archivo generado a partir del trazado. */
  const generated = (
    format: "gpx" | "json",
    summary: string,
    blocks: (data: ExportedRoute, timeZone: string) => Iterable<string>,
  ): RouteDefinition => ({
    method: "get",
    path: `/rutas/:id/${format}`,
    summary,
    access: "account",
    params: routeParams,
    responses: { 200: { description: "El archivo, como adjunto", contentType: TYPES[format] } },
    handler: async ({ params, identity }, req, res) => {
      const { id } = params as z.infer<typeof routeParams>;
      const { route, data } = await exported(identity.account.id, id);
      const { timeZone } = identity.account;
      const name = baseName(route.inicio, timeZone, route.actividad, routeIdentifier(data));
      const at = now();
      attachment(res, format, name);
      // Solo al terminar de enviarlo: una descarga interrumpida no se anota.
      res.once("finish", () => {
        background.add(identity.account.id, at, {
          tipo: "descarga",
          suceso: format,
          actor: actorOf(req),
          rutas: [
            {
              rutaId: route.id,
              inicio: route.inicio,
              actividad: route.actividad,
              nombre: route.nombre,
            },
          ],
        });
      });
      await writeBlocks(res, blocks(data, timeZone));
    },
  });

  return [
    generated("gpx", "Descargar una ruta propia en GPX 1.1", gpxBlocks),
    generated("json", "Descargar una ruta propia en el formato JSON de la app", jsonBlocks),
    {
      method: "get",
      path: "/rutas/:id/original",
      summary: "Descargar el archivo que se importó, sin cambios",
      access: "account",
      params: routeParams,
      responses: {
        200: {
          description: "El archivo original, como adjunto",
          contentType: [TYPES.gpx, TYPES.json],
        },
      },
      handler: async ({ params, identity }, req, res) => {
        const { id } = params as z.infer<typeof routeParams>;
        const accountId = identity.account.id;
        const route = await loadRoute(db, accountId, id);
        const content = await loadFile(db, accountId, route.original_id);
        // El identificador, si no es de la app, sale de los extremos del recorrido.
        const appId = route.app_id;
        const identifier =
          appId ?? routeIdentifier({ appId, ...(await loadTrace(db, accountId, route)) });
        const name = baseName(route.inicio, identity.account.timeZone, route.actividad, identifier);
        const at = now();
        attachment(res, route.origen, `${name}_original`);
        res.once("finish", () => {
          background.add(accountId, at, {
            tipo: "descarga",
            suceso: "original",
            actor: actorOf(req),
            rutas: [
              {
                rutaId: route.id,
                inicio: route.inicio,
                actividad: route.actividad,
                nombre: route.nombre,
              },
            ],
          });
        });
        res.end(content);
      },
    },
  ];
}
