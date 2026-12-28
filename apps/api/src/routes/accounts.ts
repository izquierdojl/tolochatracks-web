import { z } from "zod";
import {
  assignTemporaryPassword,
  createAccount,
  deleteAccount,
  listAccounts,
  updateAccount,
} from "../accounts/admin.ts";
import { emailField, nameField, ROLES } from "../accounts/fields.ts";
import { listedAccountSchema, listedView } from "../accounts/model.ts";
import { actorOf } from "../activity/client.ts";
import type { Database } from "../db/database.ts";
import { withoutData } from "../db/without-data.ts";
import type { RouteDefinition } from "./define.ts";

const id = z.object({ id: z.coerce.number().int().min(1).max(4_294_967_295) });
const newAccount = z.strictObject({
  correo: emailField,
  nombre: nameField,
  rol: z.enum(ROLES).default("persona"),
});
const changes = z.strictObject({
  correo: emailField.optional(),
  rol: z.enum(ROLES).optional(),
  activa: z.boolean().optional(),
});
const confirmation = z.strictObject({ correo: z.string().max(1024) });

const account = z.object({ cuenta: listedAccountSchema });
const temporary = z.object({ claveTemporal: z.string() });
const idOf = (params: unknown) => (params as z.infer<typeof id>).id;

export function accountsRoutes({ db, now }: { db: Database; now: () => Date }): RouteDefinition[] {
  return [
    {
      method: "get",
      path: "/cuentas",
      summary: "Listar las cuentas",
      access: "admin",
      responses: {
        200: {
          description: "Cuentas, ordenadas por nombre",
          schema: z.object({ cuentas: z.array(listedAccountSchema) }),
        },
      },
      handler: async (_input, _req, res) => {
        res.json({ cuentas: (await listAccounts(db)).map(listedView) });
      },
    },
    {
      method: "post",
      path: "/cuentas",
      summary: "Crear una cuenta",
      access: "admin",
      body: newAccount,
      responses: {
        201: {
          description: "Cuenta creada, con la contraseña temporal que no vuelve a mostrarse",
          schema: account.extend(temporary.shape),
        },
      },
      handler: async ({ body }, _req, res) => {
        const input = body as z.infer<typeof newAccount>;
        const created = await createAccount(db, input, now());
        res.status(201).json({
          cuenta: listedView(created.account),
          claveTemporal: created.temporary,
        });
      },
    },
    {
      method: "patch",
      path: "/cuentas/:id",
      summary: "Cambiar el correo, el rol o el estado de una cuenta",
      access: "admin",
      params: id,
      body: changes,
      responses: { 200: { description: "Cuenta cambiada", schema: account } },
      handler: async ({ params, body, identity }, req, res) => {
        const input = body as z.infer<typeof changes>;
        const updated = await updateAccount(
          db,
          identity.account.id,
          idOf(params),
          input,
          actorOf(req),
          now(),
        ).catch(withoutData("cambiar la cuenta"));
        res.json({ cuenta: listedView(updated) });
      },
    },
    {
      method: "post",
      path: "/cuentas/:id/clave-temporal",
      summary: "Asignar una contraseña temporal",
      access: "admin",
      params: id,
      responses: { 200: { description: "Contraseña temporal", schema: temporary } },
      handler: async ({ params, identity }, _req, res) => {
        const claveTemporal = await assignTemporaryPassword(
          db,
          identity.account.id,
          idOf(params),
          now(),
        ).catch(withoutData("asignar la contraseña temporal"));
        res.json({ claveTemporal });
      },
    },
    {
      method: "post",
      path: "/cuentas/:id/eliminar",
      summary: "Eliminar una cuenta, confirmando su correo",
      access: "admin",
      params: id,
      body: confirmation,
      responses: { 204: { description: "Cuenta eliminada" } },
      handler: async ({ params, body, identity }, _req, res) => {
        const { correo } = body as z.infer<typeof confirmation>;
        await deleteAccount(db, identity.account.id, idOf(params), correo);
        res.status(204).end();
      },
    },
  ];
}
