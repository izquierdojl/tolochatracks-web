import { z } from "zod";
import { actorOf } from "../activity/client.ts";
import type { Database } from "../db/database.ts";
import { withoutData } from "../db/without-data.ts";
import { MAX_ROUTE_TAGS } from "../tags/names.ts";
import { deleteTag, listTags, renameTag, tagRoutes } from "../tags/tags.ts";
import { withAccountLock } from "../tracks/lock.ts";
import type { RouteDefinition } from "./define.ts";
import { routeIds, routeParams, tagIds, tagName, tagView } from "./fields.ts";

/** Holgado: que sea la ruta, y no la petición, la que diga que se pasa. */
const MAX_ADDED = MAX_ROUTE_TAGS * 5;

const batch = z
  .strictObject({
    rutas: routeIds,
    anadir: z.array(tagName).max(MAX_ADDED).optional(),
    quitar: tagIds.optional(),
  })
  .refine(({ anadir, quitar }) => anadir?.length || quitar?.length, {
    message: "Indica alguna etiqueta que añadir o quitar",
    path: ["anadir"],
  });

const rename = z.strictObject({ nombre: tagName, unir: z.boolean().optional() });

const list = z.object({
  etiquetas: z.array(tagView.extend({ rutas: z.number().int() })),
});

export function tagRoutesDefinitions({
  db,
  now,
}: {
  db: Database;
  now: () => Date;
}): RouteDefinition[] {
  return [
    {
      method: "post",
      path: "/rutas/etiquetas",
      summary: "Añadir y quitar etiquetas en varias rutas propias, todas o ninguna",
      access: "account",
      body: batch,
      responses: { 204: { description: "Etiquetas cambiadas" } },
      handler: async ({ body, identity }, req, res) => {
        const { rutas, anadir = [], quitar = [] } = body as z.infer<typeof batch>;
        const accountId = identity.account.id;
        await withAccountLock(db, accountId, (trx) =>
          tagRoutes(trx, accountId, rutas, anadir, quitar, actorOf(req), now()),
        ).catch(withoutData("etiquetar las rutas"));
        res.status(204).end();
      },
    },
    {
      method: "get",
      path: "/etiquetas",
      summary: "Etiquetas propias, con las rutas del historial que usa cada una",
      access: "account",
      responses: { 200: { description: "Por orden alfabético", schema: list } },
      handler: async ({ identity }, _req, res) => {
        res.json({ etiquetas: await listTags(db, identity.account.id) });
      },
    },
    {
      method: "patch",
      path: "/etiquetas/:id",
      summary: "Renombrar una etiqueta propia o, confirmándolo, unirla con otra",
      access: "account",
      params: routeParams,
      body: rename,
      responses: { 200: { description: "La etiqueta que queda", schema: tagView } },
      handler: async ({ params, body, identity }, req, res) => {
        const { id } = params as z.infer<typeof routeParams>;
        const { nombre, unir = false } = body as z.infer<typeof rename>;
        const accountId = identity.account.id;
        const tag = await withAccountLock(db, accountId, (trx) =>
          renameTag(trx, accountId, id, nombre, unir, actorOf(req), now()),
        ).catch(withoutData("renombrar la etiqueta"));
        res.json(tag);
      },
    },
    {
      method: "delete",
      path: "/etiquetas/:id",
      summary: "Eliminar una etiqueta propia; sus rutas se conservan",
      access: "account",
      params: routeParams,
      responses: { 204: { description: "Etiqueta eliminada" } },
      handler: async ({ params, identity }, req, res) => {
        const { id } = params as z.infer<typeof routeParams>;
        const accountId = identity.account.id;
        await withAccountLock(db, accountId, (trx) =>
          deleteTag(trx, accountId, id, actorOf(req), now()),
        ).catch(withoutData("eliminar la etiqueta"));
        res.status(204).end();
      },
    },
  ];
}
