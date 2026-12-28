import { z } from "zod";
import { actorOf } from "../activity/client.ts";
import type { Actor } from "../activity/client.ts";
import type { Database } from "../db/database.ts";
import { withoutData } from "../db/without-data.ts";
import { decodeCursor } from "../tracks/list.ts";
import { withAccountLock } from "../tracks/lock.ts";
import {
  destroyOne,
  emptyTrash,
  listTrash,
  restoreRoutesRecorded,
  sendToTrash,
} from "../tracks/trash.ts";
import type { RouteDefinition } from "./define.ts";
import { cursor, routeIds, routeParams } from "./fields.ts";
import { listedRoute } from "./tracks.ts";

const batch = z.strictObject({ rutas: routeIds });
const query = z.object({ cursor });

const list = z.object({
  rutas: z.array(
    listedRoute.extend({
      origen: z.enum(["json", "gpx"]),
      eliminadaEn: z.iso.datetime(),
      caducaEn: z.iso.datetime(),
    }),
  ),
  siguiente: z.string().nullable().describe("Referencia para pedir la página siguiente"),
  total: z.number().int(),
});

export function trashRoutes({ db, now }: { db: Database; now: () => Date }): RouteDefinition[] {
  /** Un lote, entero o nada. */
  const move = (
    path: string,
    summary: string,
    action: string,
    apply: (trx: Database, accountId: number, ids: number[], now: Date, actor: Actor) => Promise<void>,
  ): RouteDefinition => ({
    method: "post",
    path,
    summary,
    access: "account",
    body: batch,
    responses: { 204: { description: "Hecho" } },
    handler: async ({ body, identity }, req, res) => {
      const { rutas } = body as z.infer<typeof batch>;
      const accountId = identity.account.id;
      await withAccountLock(db, accountId, (trx) =>
        apply(trx, accountId, rutas, now(), actorOf(req)),
      ).catch(withoutData(action));
      res.status(204).end();
    },
  });

  return [
    move(
      "/rutas/papelera",
      "Enviar rutas propias a la papelera",
      "enviar a la papelera",
      sendToTrash,
    ),
    {
      method: "get",
      path: "/papelera",
      summary: "Rutas de la papelera, de la borrada más recientemente a la más antigua",
      access: "account",
      query,
      responses: { 200: { description: "Una página de 25 rutas como máximo", schema: list } },
      handler: async ({ query: input, identity }, _req, res) => {
        const { cursor: after } = input as z.infer<typeof query>;
        const from = after === undefined ? undefined : decodeCursor(after);
        res.json(await listTrash(db, identity.account.id, now(), from));
      },
    },
    move(
      "/papelera/restaurar",
      "Restaurar rutas de la papelera",
      "restaurar",
      restoreRoutesRecorded,
    ),
    {
      method: "delete",
      path: "/papelera/:id",
      summary: "Eliminar definitivamente una ruta de la papelera",
      access: "account",
      params: routeParams,
      responses: { 204: { description: "Ruta eliminada" } },
      handler: async ({ params, identity }, req, res) => {
        const { id } = params as z.infer<typeof routeParams>;
        const accountId = identity.account.id;
        await withAccountLock(db, accountId, (trx) =>
          destroyOne(trx, accountId, id, now(), actorOf(req)),
        ).catch(withoutData("eliminar la ruta"));
        res.status(204).end();
      },
    },
    {
      method: "delete",
      path: "/papelera",
      summary: "Vaciar la papelera",
      access: "account",
      responses: {
        200: {
          description: "Cuántas rutas se han eliminado",
          schema: z.object({ rutas: z.number().int() }),
        },
      },
      handler: async ({ identity }, req, res) => {
        const accountId = identity.account.id;
        const rutas = await withAccountLock(db, accountId, (trx) =>
          emptyTrash(trx, accountId, now(), actorOf(req)),
        ).catch(withoutData("vaciar la papelera"));
        res.json({ rutas });
      },
    },
  ];
}
