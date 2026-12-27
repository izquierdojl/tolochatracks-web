import { z } from "zod";
import { ACTIVITIES } from "../calculations/types.ts";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import { importFile } from "../imports/import.ts";
import type { RouteDefinition } from "./define.ts";

export const MAX_FILE_BYTES = 25 * 1024 * 1024;

const query = z.object({
  reemplazar: z.coerce.number().int().min(1).max(4_294_967_295).optional(),
});

const notice = z.object({ codigo: z.string(), mensaje: z.string() });
const response = z.object({
  formato: z.enum(["json", "gpx"]),
  resultados: z.array(
    z.object({
      indice: z.number().int(),
      nombre: z.string().nullable(),
      estado: z.enum(["importada", "reemplazada", "repetida", "rechazada"]),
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

/** El error del controlador puede llevar datos de la ruta: solo se conserva su código. */
function withoutData(error: unknown): never {
  if (error instanceof AppError) throw error;
  const { code } = (error ?? {}) as { code?: unknown };
  throw new Error(`No se pudo importar el archivo (${typeof code === "string" ? code : "interno"})`);
}

export function importRoutes({ db, now }: { db: Database; now: () => Date }): RouteDefinition[] {
  return [
    {
      method: "post",
      path: "/importaciones",
      summary: "Importar un archivo JSON de TolochaTracks o GPX, o reemplazar una ruta con él",
      access: "account",
      query,
      rawBody: { limit: MAX_FILE_BYTES },
      responses: { 200: { description: "Resultado de cada ruta del archivo", schema: response } },
      handler: async ({ query: input, body, identity }, _req, res) => {
        const { reemplazar } = input as z.infer<typeof query>;
        const result = await importFile(
          db,
          identity.account.id,
          body as Buffer,
          now(),
          reemplazar,
        ).catch(withoutData);
        res.json(result);
      },
    },
  ];
}
