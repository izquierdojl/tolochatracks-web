import { z } from "zod";
import { nameField, TIME_ZONES, timeZoneField } from "../accounts/fields.ts";
import { ownAccountSchema, ownView } from "../accounts/model.ts";
import { changePassword, updateProfile } from "../accounts/self.ts";
import type { AttemptLimiter } from "../auth/attempts.ts";
import { setSessionCookie } from "../auth/cookie.ts";
import type { Database } from "../db/database.ts";
import type { RouteDefinition } from "./define.ts";

const passwords = z.strictObject({
  actual: z.string().min(1).max(1024),
  nueva: z.string().max(1024),
});

const profile = z.strictObject({
  nombre: nameField.optional(),
  zonaHoraria: timeZoneField.optional(),
});

/** Ninguna admite un identificador de cuenta: usan siempre el de la sesión. */
export function accountRoutes(services: {
  db: Database;
  limiter: AttemptLimiter;
}): RouteDefinition[] {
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
        const sessionId = await changePassword(services, identity, {
          current: actual,
          next: nueva,
        });
        setSessionCookie(req, res, sessionId, identity.keep);
        res.status(204).end();
      },
    },
    {
      method: "patch",
      path: "/cuenta",
      summary: "Cambiar el nombre y la zona horaria propios",
      access: "account",
      body: profile,
      responses: {
        200: { description: "Datos guardados", schema: z.object({ cuenta: ownAccountSchema }) },
      },
      handler: async ({ body, identity }, _req, res) => {
        const changes = body as z.infer<typeof profile>;
        const account = await updateProfile(services.db, identity.account, changes);
        res.json({ cuenta: ownView(account) });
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
