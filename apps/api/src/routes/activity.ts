import { z } from "zod";
import { actorOf } from "../activity/client.ts";
import { changeSchema, noticeSchema } from "../activity/events.ts";
import {
  clearActivity,
  listActivity,
  listEntryRoutes,
} from "../activity/list.ts";
import { ACTIVITIES } from "../calculations/types.ts";
import type { Database } from "../db/database.ts";
import { withoutData } from "../db/without-data.ts";
import { AppError } from "../errors.ts";
import { dayRange } from "../tracks/dates.ts";
import { decodeCursor } from "../tracks/list.ts";
import type { RouteDefinition } from "./define.ts";
import { cursor, routeParams } from "./fields.ts";
import { ACTIVITY_ORIGINS, ACTIVITY_TYPES } from "../activity/events.ts";

const year = (text: string) => Number(text.slice(0, 4)) >= 1000;
const day = z.iso.date({ abort: true }).refine(year, "El año no es válido");

const listQuery = z
  .object({
    tipo: z.enum(ACTIVITY_TYPES).optional(),
    origen: z.enum(ACTIVITY_ORIGINS).optional(),
    desde: day.optional(),
    hasta: day.optional(),
    errores: z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .optional(),
    cursor,
  })
  .superRefine(({ desde, hasta }, context) => {
    if (desde === undefined || hasta === undefined || desde <= hasta) return;
    context.addIssue({
      code: "custom",
      path: ["hasta"],
      message: "No puede ser anterior a la fecha inicial",
    });
  });

const routesQuery = z.object({
  cursor: z
    .string()
    .regex(/^\d{1,10}$/, "La referencia de página no es válida")
    .transform(Number)
    .refine((value) => value <= 4_294_967_295, "La referencia de página no es válida")
    .optional(),
});

const routeSchema = z.object({
  id: z.number().int().nullable(),
  visible: z.boolean(),
  inicio: z.iso.datetime().nullable(),
  actividad: z.enum(ACTIVITIES).nullable(),
  nombre: z.string().nullable(),
  resultado: z.string().nullable(),
  cambios: z.array(changeSchema),
  motivo: noticeSchema.nullable(),
  avisos: z.array(noticeSchema),
});

const entrySchema = z.object({
  id: z.number().int(),
  fecha: z.iso.datetime(),
  tipo: z.enum(ACTIVITY_TYPES),
  suceso: z.string(),
  origen: z.enum(ACTIVITY_ORIGINS),
  error: z.boolean(),
  archivo: z.string().nullable(),
  ip: z.string().nullable(),
  navegador: z.string().nullable(),
  datos: z.record(z.string(), z.unknown()).nullable(),
  numeroRutas: z.number().int(),
  ruta: routeSchema.nullable(),
});

const listResponse = z.object({
  entradas: z.array(entrySchema),
  siguiente: z.string().nullable().describe("Referencia para pedir la página siguiente"),
});

const routesResponse = z.object({
  rutas: z.array(routeSchema),
  siguiente: z.string().nullable().describe("Posición de la página siguiente"),
});

export function activityRoutes({ db, now }: { db: Database; now: () => Date }): RouteDefinition[] {
  return [
    {
      method: "get",
      path: "/registro",
      summary: "Entradas del registro de la cuenta, de la más reciente a la más antigua",
      access: "account",
      query: listQuery,
      responses: {
        200: { description: "Una página de 25 entradas como máximo", schema: listResponse },
      },
      handler: async ({ query, identity }, _req, res) => {
        const { tipo, origen, desde, hasta, errores, cursor: after } = query as z.infer<
          typeof listQuery
        >;
        const range = dayRange(desde, hasta, identity.account.timeZone);
        const from = after === undefined ? undefined : decodeCursor(after);
        res.json(
          await listActivity(
            db,
            identity.account.id,
            { tipo, origen, range, errors: errores },
            now(),
            from,
          ),
        );
      },
    },
    {
      method: "get",
      path: "/registro/:id/rutas",
      summary: "Rutas de una entrada del registro propio",
      access: "account",
      params: routeParams,
      query: routesQuery,
      responses: {
        200: { description: "Una página de 100 rutas como máximo", schema: routesResponse },
      },
      handler: async ({ params, query, identity }, _req, res) => {
        const { id } = params as z.infer<typeof routeParams>;
        const { cursor: after } = query as z.infer<typeof routesQuery>;
        const result = await listEntryRoutes(
          db,
          identity.account.id,
          id,
          now(),
          after,
        );
        if (!result) throw new AppError(404, "NOT_FOUND", "La entrada no existe");
        res.json(result);
      },
    },
    {
      method: "delete",
      path: "/registro",
      summary: "Vaciar el registro propio; queda una entrada que lo indica",
      access: "account",
      responses: { 204: { description: "Registro vaciado" } },
      handler: async ({ identity }, req, res) => {
        await clearActivity(db, identity.account.id, now(), actorOf(req)).catch(
          withoutData("vaciar el registro"),
        );
        res.status(204).end();
      },
    },
  ];
}
