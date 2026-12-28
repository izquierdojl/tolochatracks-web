import { z } from "zod";
import { actorOf } from "../activity/client.ts";
import type { ActivityBackground } from "../activity/background.ts";
import { ACTIVITIES } from "../calculations/types.ts";
import type { Database } from "../db/database.ts";
import { withoutData } from "../db/without-data.ts";
import { appErrorOf } from "../errors.ts";
import { fileNameFromHeader } from "../imports/file.ts";
import { importFile } from "../imports/import.ts";
import type { RouteDefinition } from "./define.ts";

export const MAX_FILE_BYTES = 25 * 1024 * 1024;

const id = z.coerce.number().int().min(1).max(4_294_967_295).optional();
const query = z
  .object({ reemplazar: id, restaurar: id })
  .refine(({ reemplazar, restaurar }) => reemplazar === undefined || restaurar === undefined, {
    path: ["restaurar"],
    message: "No se puede reemplazar y restaurar a la vez",
  });

const notice = z.object({ codigo: z.string(), mensaje: z.string() });
const response = z.object({
  formato: z.enum(["json", "gpx"]),
  resultados: z.array(
    z.object({
      indice: z.number().int(),
      nombre: z.string().nullable(),
      estado: z.enum(["importada", "reemplazada", "repetida", "papelera", "restaurada", "rechazada"]),
      ruta: z
        .object({
          id: z.number().int(),
          inicio: z.iso.datetime(),
          actividad: z.enum(ACTIVITIES),
          distanciaMetros: z.number(),
          tiempoActivoSegundos: z.number(),
        })
        .nullable(),
      reemplazable: z.boolean(),
      motivo: notice.nullable(),
      avisos: z.array(notice),
    }),
  ),
});

/** Suceso según lo que pide la dirección, sin mirar el identificador de la ruta. */
function importEvent(req: { query: unknown }): "importar" | "reemplazar" | "restaurar" {
  const { reemplazar, restaurar } = (req.query ?? {}) as {
    reemplazar?: unknown;
    restaurar?: unknown;
  };
  if (restaurar !== undefined) return "restaurar";
  if (reemplazar !== undefined) return "reemplazar";
  return "importar";
}

export function importRoutes({
  db,
  now,
  background,
}: {
  db: Database;
  now: () => Date;
  background: ActivityBackground;
}): RouteDefinition[] {
  return [
    {
      method: "post",
      path: "/importaciones",
      summary: "Importar un archivo JSON de TolochaTracks o GPX, o reemplazar o restaurar una ruta con él",
      access: "account",
      query,
      rawBody: { limit: MAX_FILE_BYTES },
      headers: {
        "X-Nombre-Archivo": {
          description: "Nombre del archivo, codificado con encodeURIComponent",
          required: false,
        },
      },
      responses: { 200: { description: "Resultado de cada ruta del archivo", schema: response } },
      onError: (error, identity, req) => {
        const appError = appErrorOf(error);
        background.add(identity.account.id, now(), {
          tipo: "importacion",
          suceso: importEvent(req),
          actor: actorOf(req),
          error: true,
          archivo: fileNameFromHeader(req.get("X-Nombre-Archivo")),
          datos: {
            formato: null,
            motivo: { codigo: appError.code, mensaje: appError.message },
          },
        });
      },
      handler: async ({ query: input, body, identity }, req, res) => {
        const { reemplazar, restaurar } = input as z.infer<typeof query>;
        const target = {
          replace: reemplazar,
          restore: restaurar,
          actor: actorOf(req),
          archivo: fileNameFromHeader(req.get("X-Nombre-Archivo")),
        };
        const result = await importFile(db, identity.account.id, body as Buffer, now(), target).catch(
          withoutData("importar el archivo"),
        );
        res.json(result);
      },
    },
  ];
}
