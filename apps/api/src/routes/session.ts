import { z } from "zod";
import { avatarSavedAt } from "../accounts/avatar.ts";
import { EMAIL_MAX } from "../accounts/fields.ts";
import { ownAccountSchema, ownView } from "../accounts/model.ts";
import { afterResponse } from "../activity/after-response.ts";
import { actorOf } from "../activity/client.ts";
import type { ActivityEvent } from "../activity/events.ts";
import { clearSessionCookie, readSessionId, setSessionCookie } from "../auth/cookie.ts";
import { login, type LoginServices } from "../auth/login.ts";
import { deleteSession, findSession } from "../auth/sessions.ts";
import type { RouteDefinition } from "./define.ts";

const credentials = z.strictObject({
  correo: z.string().trim().toLowerCase().min(1).max(EMAIL_MAX),
  clave: z.string().min(1).max(1024),
  mantener: z.boolean().default(false),
});

export function sessionRoutes(services: LoginServices): RouteDefinition[] {
  const { db, now, background } = services;
  return [
    {
      method: "post",
      path: "/sesion",
      summary: "Iniciar sesión",
      access: "public",
      sensitive: true,
      body: credentials,
      responses: {
        200: { description: "Sesión iniciada", schema: z.object({ cuenta: ownAccountSchema }) },
      },
      handler: async ({ body }, req, res) => {
        const { correo, clave, mantener } = body as z.infer<typeof credentials>;
        const actor = actorOf(req);
        const at = now();
        // Después de responder, sin esperar a la escritura: así el tiempo no delata la cuenta.
        const annotate = (accountId: number, event: ActivityEvent) =>
          afterResponse(res, () => background.add(accountId, at, event));
        const { account, sessionId } = await login(
          services,
          {
            email: correo,
            password: clave,
            keep: mantener,
            address: req.ip ?? "",
          },
          (rejected, motivo, espera) => {
            annotate(rejected.id, {
              tipo: "acceso",
              suceso: "rechazado",
              actor,
              error: true,
              datos: { motivo, ...(espera ? { espera: true as const } : {}) },
            });
          },
        );
        annotate(account.id, { tipo: "acceso", suceso: "entrada", actor });
        setSessionCookie(req, res, sessionId, mantener);
        res.json({ cuenta: ownView(account, await avatarSavedAt(db, account.id)) });
      },
    },
    {
      method: "get",
      path: "/sesion",
      summary: "Consultar la sesión propia",
      access: "public",
      responses: {
        200: {
          description: "La cuenta de la sesión, o nulo si no hay ninguna",
          schema: z.object({ cuenta: ownAccountSchema.nullable() }),
        },
      },
      handler: async (_input, req, res) => {
        const id = readSessionId(req);
        const identity = id ? await findSession(db, id, now()) : undefined;
        res.set("Cache-Control", "no-store").json({
          cuenta: identity
            ? ownView(identity.account, await avatarSavedAt(db, identity.account.id))
            : null,
        });
      },
    },
    {
      method: "delete",
      path: "/sesion",
      summary: "Cerrar sesión",
      access: "public",
      responses: { 204: { description: "Sesión cerrada, aunque ya no existiera" } },
      handler: async (_input, req, res) => {
        const id = readSessionId(req);
        const at = now();
        // Antes de esperar a nada: al cerrarse la conexión se pierde la IP.
        const actor = actorOf(req);
        const identity = id ? await findSession(db, id, at) : undefined;
        if (id) await deleteSession(db, id);
        if (identity) {
          afterResponse(res, () =>
            background.add(identity.account.id, at, { tipo: "acceso", suceso: "salida", actor }),
          );
        }
        clearSessionCookie(req, res);
        res.set("Cache-Control", "no-store").status(204).end();
      },
    },
  ];
}
