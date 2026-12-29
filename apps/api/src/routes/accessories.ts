import { z } from "zod";
import {
  createAccessory,
  deleteAccessory,
  editAccessory,
  listAccessories,
  loadAccessory,
  reactivateAccessory,
  retireAccessory,
} from "../accessories/accessories.ts";
import {
  addToPreviousRoutes,
  batchRouteAccessories,
  countPreviousRoutes,
} from "../accessories/links.ts";
import {
  createAccessoryBody,
  editAccessoryBody,
  previousRoutesBody,
  previousRoutesQuery,
  renameTypeBody,
  retirementBody,
} from "../accessories/input.ts";
import { MAX_PHOTO_BYTES } from "../accessories/names.ts";
import {
  loadAccessoryPhoto,
  removeAccessoryPhoto,
  saveAccessoryPhoto,
} from "../accessories/photo.ts";
import {
  deleteAccessoryType,
  listAccessoryTypes,
  renameAccessoryType,
} from "../accessories/types.ts";
import { actorOf } from "../activity/client.ts";
import { ACTIVITIES } from "../calculations/types.ts";
import type { Database } from "../db/database.ts";
import { withoutData } from "../db/without-data.ts";
import { withAccountLock } from "../tracks/lock.ts";
import type { RouteDefinition } from "./define.ts";
import { id, routeIds, routeParams, tagView } from "./fields.ts";

const unique = <T>(list: T[]) => [...new Set(list)];

const usageSchema = z.object({
  salidas: z.number().int(),
  distanciaMetros: z.number(),
  tiempoActivoSegundos: z.number(),
  costePorSalidaCentimos: z.number().nullable(),
  costePorKmCentimos: z.number().nullable(),
});

const accessorySchema = z.object({
  id: z.number().int(),
  modelo: z.string(),
  descripcion: z.string().nullable(),
  precioCentimos: z.number().int(),
  adquirido: z.iso.date(),
  retirado: z.iso.date().nullable(),
  tipo: tagView.nullable(),
  actividades: z.array(z.enum(ACTIVITIES)),
  fotoEn: z.iso.datetime().nullable(),
  rutas: z.number().int(),
  uso: usageSchema,
});

const listResponse = z.object({ accesorios: z.array(accessorySchema) });

const typeSchema = z.object({
  id: z.number().int(),
  nombre: z.string(),
  accesorios: z.number().int(),
});

const typesResponse = z.object({ tipos: z.array(typeSchema) });

const countResponse = z.object({ rutas: z.number().int() });

const batch = z
  .strictObject({
    rutas: routeIds,
    anadir: z.array(id).transform(unique).optional(),
    quitar: z.array(id).transform(unique).optional(),
  })
  .refine(({ anadir, quitar }) => anadir?.length || quitar?.length, {
    message: "Indica algún accesorio que añadir o quitar",
    path: ["anadir"],
  })
  .refine(
    ({ anadir = [], quitar = [] }) => !anadir.some((item) => quitar.includes(item)),
    {
      message: "Un accesorio no puede añadirse y quitarse a la vez",
      path: ["anadir"],
    },
  );

export function accessoryRoutes({
  db,
  now,
}: {
  db: Database;
  now: () => Date;
}): RouteDefinition[] {
  return [
    {
      method: "get",
      path: "/accesorios",
      summary: "Accesorios propios, primero los que están en uso y después los retirados",
      access: "account",
      responses: { 200: { description: "Con sus cifras de uso", schema: listResponse } },
      handler: async ({ identity }, _req, res) => {
        res.json({ accesorios: await listAccessories(db, identity.account.id) });
      },
    },
    {
      method: "post",
      path: "/accesorios",
      summary: "Crear un accesorio propio",
      access: "account",
      body: createAccessoryBody,
      responses: { 201: { description: "El accesorio creado", schema: accessorySchema } },
      handler: async ({ body, identity }, req, res) => {
        const accountId = identity.account.id;
        const created = await withAccountLock(db, accountId, (trx) =>
          createAccessory(trx, accountId, body as z.infer<typeof createAccessoryBody>, now(), actorOf(req)),
        ).catch(withoutData("crear el accesorio"));
        res.status(201).json(created);
      },
    },
    {
      method: "get",
      path: "/accesorios/:id",
      summary: "Consultar un accesorio propio",
      access: "account",
      params: routeParams,
      responses: { 200: { description: "El accesorio", schema: accessorySchema } },
      handler: async ({ params, identity }, _req, res) => {
        const { id: accessoryId } = params as z.infer<typeof routeParams>;
        res.json(await loadAccessory(db, identity.account.id, accessoryId));
      },
    },
    {
      method: "patch",
      path: "/accesorios/:id",
      summary: "Editar los campos indicados de un accesorio propio",
      access: "account",
      params: routeParams,
      body: editAccessoryBody,
      responses: { 200: { description: "El accesorio tras el cambio", schema: accessorySchema } },
      handler: async ({ params, body, identity }, req, res) => {
        const { id: accessoryId } = params as z.infer<typeof routeParams>;
        const accountId = identity.account.id;
        const updated = await withAccountLock(db, accountId, (trx) =>
          editAccessory(
            trx,
            accountId,
            accessoryId,
            body as z.infer<typeof editAccessoryBody>,
            now(),
            actorOf(req),
          ),
        ).catch(withoutData("guardar el accesorio"));
        res.json(updated);
      },
    },
    {
      method: "delete",
      path: "/accesorios/:id",
      summary: "Eliminar un accesorio propio; sus rutas se conservan",
      access: "account",
      params: routeParams,
      responses: { 204: { description: "Accesorio eliminado" } },
      handler: async ({ params, identity }, req, res) => {
        const { id: accessoryId } = params as z.infer<typeof routeParams>;
        const accountId = identity.account.id;
        await withAccountLock(db, accountId, (trx) =>
          deleteAccessory(trx, accountId, accessoryId, now(), actorOf(req)),
        ).catch(withoutData("eliminar el accesorio"));
        res.status(204).end();
      },
    },
    {
      method: "put",
      path: "/accesorios/:id/retirada",
      summary: "Retirar un accesorio propio con su fecha",
      access: "account",
      params: routeParams,
      body: retirementBody,
      responses: { 200: { description: "El accesorio retirado", schema: accessorySchema } },
      handler: async ({ params, body, identity }, req, res) => {
        const { id: accessoryId } = params as z.infer<typeof routeParams>;
        const { fecha } = body as z.infer<typeof retirementBody>;
        const accountId = identity.account.id;
        const retired = await withAccountLock(db, accountId, (trx) =>
          retireAccessory(trx, accountId, accessoryId, fecha, now(), actorOf(req)),
        ).catch(withoutData("retirar el accesorio"));
        res.json(retired);
      },
    },
    {
      method: "delete",
      path: "/accesorios/:id/retirada",
      summary: "Reactivar un accesorio propio retirado",
      access: "account",
      params: routeParams,
      responses: { 200: { description: "El accesorio reactivado", schema: accessorySchema } },
      handler: async ({ params, identity }, req, res) => {
        const { id: accessoryId } = params as z.infer<typeof routeParams>;
        const accountId = identity.account.id;
        const reactivated = await withAccountLock(db, accountId, (trx) =>
          reactivateAccessory(trx, accountId, accessoryId, now(), actorOf(req)),
        ).catch(withoutData("reactivar el accesorio"));
        res.json(reactivated);
      },
    },
    {
      method: "get",
      path: "/accesorios/:id/foto",
      summary: "Consultar la foto de un accesorio propio",
      access: "account",
      params: routeParams,
      responses: { 200: { description: "La imagen", contentType: "image/jpeg" } },
      handler: async ({ params, identity }, _req, res) => {
        const { id: accessoryId } = params as z.infer<typeof routeParams>;
        const data = await loadAccessoryPhoto(db, identity.account.id, accessoryId);
        res.setHeader("Content-Type", "image/jpeg");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.end(data);
      },
    },
    {
      method: "put",
      path: "/accesorios/:id/foto",
      summary: "Guardar o sustituir la foto de un accesorio propio: un JPEG de hasta 1024 × 1024",
      access: "account",
      params: routeParams,
      rawBody: { limit: MAX_PHOTO_BYTES },
      responses: { 200: { description: "El accesorio con su foto", schema: accessorySchema } },
      handler: async ({ params, body, identity }, req, res) => {
        const { id: accessoryId } = params as z.infer<typeof routeParams>;
        const accountId = identity.account.id;
        const saved = await saveAccessoryPhoto(
          db,
          accountId,
          accessoryId,
          body as Buffer,
          now(),
          actorOf(req),
        ).catch(withoutData("guardar la foto del accesorio"));
        res.json(saved);
      },
    },
    {
      method: "delete",
      path: "/accesorios/:id/foto",
      summary: "Quitar la foto de un accesorio propio",
      access: "account",
      params: routeParams,
      responses: { 204: { description: "Foto quitada" } },
      handler: async ({ params, identity }, req, res) => {
        const { id: accessoryId } = params as z.infer<typeof routeParams>;
        const accountId = identity.account.id;
        await removeAccessoryPhoto(db, accountId, accessoryId, now(), actorOf(req)).catch(
          withoutData("quitar la foto del accesorio"),
        );
        res.status(204).end();
      },
    },
    {
      method: "get",
      path: "/accesorios/:id/rutas-anteriores",
      summary: "Cuántas rutas del historial recibirían un accesorio propio",
      access: "account",
      params: routeParams,
      query: previousRoutesQuery,
      responses: { 200: { description: "Cuántas se añadirían", schema: countResponse } },
      handler: async ({ params, query, identity }, _req, res) => {
        const { id: accessoryId } = params as z.infer<typeof routeParams>;
        const { desde, actividad } = query as z.infer<typeof previousRoutesQuery>;
        const rutas = await countPreviousRoutes(
          db,
          identity.account.id,
          accessoryId,
          desde,
          actividad,
        );
        res.json({ rutas });
      },
    },
    {
      method: "post",
      path: "/accesorios/:id/rutas-anteriores",
      summary: "Añadir un accesorio propio a las rutas del historial de unas actividades desde un día",
      access: "account",
      params: routeParams,
      body: previousRoutesBody,
      responses: { 200: { description: "Cuántas se han añadido", schema: countResponse } },
      handler: async ({ params, body, identity }, req, res) => {
        const { id: accessoryId } = params as z.infer<typeof routeParams>;
        const { desde, actividades } = body as z.infer<typeof previousRoutesBody>;
        const accountId = identity.account.id;
        const rutas = await withAccountLock(db, accountId, (trx) =>
          addToPreviousRoutes(
            trx,
            accountId,
            accessoryId,
            desde,
            actividades,
            actorOf(req),
            now(),
          ),
        ).catch(withoutData("añadir el accesorio a las rutas anteriores"));
        res.json({ rutas });
      },
    },
    {
      method: "get",
      path: "/tipos-accesorio",
      summary: "Tipos de accesorio propios, con su número de accesorios",
      access: "account",
      responses: { 200: { description: "Por orden alfabético", schema: typesResponse } },
      handler: async ({ identity }, _req, res) => {
        res.json({ tipos: await listAccessoryTypes(db, identity.account.id) });
      },
    },
    {
      method: "patch",
      path: "/tipos-accesorio/:id",
      summary: "Renombrar un tipo propio o, confirmándolo, unirlo con otro",
      access: "account",
      params: routeParams,
      body: renameTypeBody,
      responses: { 200: { description: "El tipo que queda", schema: typeSchema } },
      handler: async ({ params, body, identity }, req, res) => {
        const { id: typeId } = params as z.infer<typeof routeParams>;
        const { nombre, unir = false } = body as z.infer<typeof renameTypeBody>;
        const accountId = identity.account.id;
        const type = await withAccountLock(db, accountId, (trx) =>
          renameAccessoryType(trx, accountId, typeId, nombre, unir, actorOf(req), now()),
        ).catch(withoutData("renombrar el tipo de accesorio"));
        res.json(type);
      },
    },
    {
      method: "delete",
      path: "/tipos-accesorio/:id",
      summary: "Eliminar un tipo propio; sus accesorios quedan sin tipo",
      access: "account",
      params: routeParams,
      responses: { 204: { description: "Tipo eliminado" } },
      handler: async ({ params, identity }, req, res) => {
        const { id: typeId } = params as z.infer<typeof routeParams>;
        const accountId = identity.account.id;
        await withAccountLock(db, accountId, (trx) =>
          deleteAccessoryType(trx, accountId, typeId, now(), actorOf(req)),
        ).catch(withoutData("eliminar el tipo de accesorio"));
        res.status(204).end();
      },
    },
    {
      method: "post",
      path: "/rutas/accesorios",
      summary: "Añadir y quitar accesorios en varias rutas propias, todas o ninguna",
      access: "account",
      body: batch,
      responses: { 204: { description: "Accesorios cambiados" } },
      handler: async ({ body, identity }, req, res) => {
        const { rutas, anadir = [], quitar = [] } = body as z.infer<typeof batch>;
        const accountId = identity.account.id;
        await withAccountLock(db, accountId, (trx) =>
          batchRouteAccessories(trx, accountId, rutas, anadir, quitar, actorOf(req), now()),
        ).catch(withoutData("cambiar los accesorios de las rutas"));
        res.status(204).end();
      },
    },
  ];
}
