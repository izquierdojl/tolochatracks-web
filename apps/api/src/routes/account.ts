import type { Response } from "express";
import { z } from "zod";
import { loadAvatar, removeAvatar, saveAvatar, avatarSavedAt } from "../accounts/avatar.ts";
import { AVATAR_MAX_BYTES } from "../accounts/avatar-image.ts";
import { nameField, ROUTE_VIEWS, TIME_ZONES, timeZoneField } from "../accounts/fields.ts";
import { type Account, ownAccountSchema, ownView } from "../accounts/model.ts";
import { changePassword, updateProfile } from "../accounts/self.ts";
import { actorOf } from "../activity/client.ts";
import type { AttemptLimiter } from "../auth/attempts.ts";
import { setSessionCookie } from "../auth/cookie.ts";
import type { Database } from "../db/database.ts";
import { withoutData } from "../db/without-data.ts";
import type { RouteDefinition } from "./define.ts";

const passwords = z.strictObject({
  actual: z.string().min(1).max(1024),
  nueva: z.string().max(1024),
});

const profile = z.strictObject({
  nombre: nameField.optional(),
  zonaHoraria: timeZoneField.optional(),
  vistaRutas: z.enum(ROUTE_VIEWS).optional(),
});

const own = z.object({ cuenta: ownAccountSchema });

/** Ninguna admite un identificador de cuenta: usan siempre el de la sesión. */
export function accountRoutes(services: {
  db: Database;
  limiter: AttemptLimiter;
  now: () => Date;
}): RouteDefinition[] {
  const { db, now } = services;
  const sendAccount = async (res: Response, account: Account) => {
    res.json({ cuenta: ownView(account, await avatarSavedAt(db, account.id)) });
  };
  return [
    {
      method: "put",
      path: "/cuenta/clave",
      summary: "Cambiar la contraseña propia",
      access: "session",
      body: passwords,
      responses: { 204: { description: "Contraseña cambiada" } },
      handler: async ({ body, identity }, req, res) => {
        const { actual, nueva } = body as z.infer<typeof passwords>;
        const sessionId = await changePassword(
          services,
          identity,
          { current: actual, next: nueva },
          actorOf(req),
          now(),
        ).catch(withoutData("cambiar la contraseña"));
        setSessionCookie(req, res, sessionId, identity.keep);
        res.status(204).end();
      },
    },
    {
      method: "patch",
      path: "/cuenta",
      summary: "Cambiar el nombre, la zona horaria y la vista por defecto propios",
      access: "account",
      body: profile,
      responses: { 200: { description: "Datos guardados", schema: own } },
      handler: async ({ body, identity }, req, res) => {
        const changes = body as z.infer<typeof profile>;
        const account = await updateProfile(
          db,
          identity.account,
          changes,
          actorOf(req),
          now(),
        ).catch(withoutData("guardar los datos propios"));
        await sendAccount(res, account);
      },
    },
    {
      method: "get",
      path: "/cuenta/avatar",
      summary: "Consultar el avatar propio",
      access: "account",
      responses: { 200: { description: "La imagen", contentType: "image/jpeg" } },
      handler: async ({ identity }, _req, res) => {
        const data = await loadAvatar(db, identity.account.id);
        res.setHeader("Content-Type", "image/jpeg");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.end(data);
      },
    },
    {
      method: "put",
      path: "/cuenta/avatar",
      summary: "Guardar el avatar propio: un JPEG de 256 × 256 sin metadatos",
      access: "account",
      rawBody: { limit: AVATAR_MAX_BYTES },
      responses: { 200: { description: "Avatar guardado", schema: own } },
      handler: async ({ body, identity }, req, res) => {
        await saveAvatar(db, identity.account.id, body as Buffer, now(), actorOf(req));
        await sendAccount(res, identity.account);
      },
    },
    {
      method: "delete",
      path: "/cuenta/avatar",
      summary: "Quitar el avatar propio",
      access: "account",
      responses: { 200: { description: "Sin avatar, aunque no lo hubiera", schema: own } },
      handler: async ({ identity }, req, res) => {
        await removeAvatar(db, identity.account.id, now(), actorOf(req)).catch(
          withoutData("quitar el avatar"),
        );
        await sendAccount(res, identity.account);
      },
    },
    {
      method: "get",
      path: "/zonas-horarias",
      summary: "Zonas horarias admitidas",
      access: "account",
      responses: {
        200: { description: "Zonas", schema: z.object({ zonas: z.array(z.string()) }) },
      },
      handler: (_input, _req, res) => {
        res.json({ zonas: TIME_ZONES });
      },
    },
  ];
}
