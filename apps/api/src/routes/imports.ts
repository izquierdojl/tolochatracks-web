import { z } from "zod";
import { ACTIVITIES } from "../calculations/types.ts";
import type { Database } from "../db/database.ts";
import { withoutData } from "../db/without-data.ts";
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

export function importRoutes({ db, now }: { db: Database; now: () => Date }): RouteDefinition[] {
  return [
    {
      method: "post",
      path: "/importaciones",
      summary: "Importar un archivo JSON de TolochaTracks o GPX, o reemplazar o restaurar una ruta con él",
      access: "account",
      query,
      rawBody: { limit: MAX_FILE_BYTES },
      responses: { 200: { description: "Resultado de cada ruta del archivo", schema: response } },
      handler: async ({ query: input, body, identity }, _req, res) => {
        const { reemplazar, restaurar } = input as z.infer<typeof query>;
        const target = { replace: reemplazar, restore: restaurar };
        const result = await importFile(db, identity.account.id, body as Buffer, now(), target).catch(
          withoutData("importar el archivo"),
        );
        res.json(result);
      },
    },
  ];
}
