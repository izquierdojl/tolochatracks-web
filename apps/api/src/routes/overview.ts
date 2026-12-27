import { z } from "zod";
import { ACTIVITIES } from "../calculations/types.ts";
import type { Database } from "../db/database.ts";
import { PERIODS } from "../tracks/dates.ts";
import { overview } from "../tracks/overview.ts";
import { records } from "../tracks/records.ts";
import type { RouteDefinition } from "./define.ts";
import { activity, tagFilter } from "./fields.ts";

/** El primer lunes y el último domingo que caben enteros en una columna `datetime`. */
const FIRST_DATE = "1000-01-06";
const LAST_DATE = "9999-12-26";

const overviewQuery = z.object({
  periodo: z.enum(PERIODS).default("mes"),
  fecha: z.iso
    .date({ abort: true })
    .refine(
      (date) => date >= FIRST_DATE && date <= LAST_DATE,
      `Debe estar entre ${FIRST_DATE} y ${LAST_DATE}`,
    )
    .optional(),
  actividad: activity,
  etiqueta: tagFilter,
});

const recordsQuery = z.object({ actividad: activity, etiqueta: tagFilter });

const value = z.number().nullable();

const figures = z.object({
  rutas: z.number().int(),
  distanciaMetros: z.number(),
  tiempoActivoSegundos: z.number(),
  desnivelPositivoMetros: value.describe("Nulo si hay rutas y ninguna tiene altitud"),
  rutasSinAltitud: z.number().int(),
  velocidadMedia: value.describe(
    "Distancia entre tiempo activo, en m/s. En los totales y tramos, solo con actividad",
  ),
});

const overviewResponse = z.object({
  periodo: z.enum(PERIODS),
  desde: z.iso.date(),
  hasta: z.iso.date(),
  totales: figures,
  tramos: z
    .array(figures.extend({ desde: z.iso.date() }))
    .describe("Cada día del periodo o, en el año, cada mes"),
  actividades: z
    .array(figures.extend({ actividad: z.enum(ACTIVITIES) }))
    .describe("Solo las que tienen rutas; ignora el filtro de actividad"),
  sinFiltros: z
    .object({ cuenta: z.number().int(), periodo: z.number().int() })
    .describe("Número de rutas sin aplicar filtros"),
});

const record = z
  .object({
    valor: z.number(),
    ruta: z.object({
      id: z.number().int(),
      nombre: z.string().nullable(),
      actividad: z.enum(ACTIVITIES),
      inicio: z.iso.datetime(),
    }),
  })
  .nullable();

const recordsResponse = z.object({
  distancia: record.describe("En metros"),
  tiempoActivo: record.describe("En segundos"),
  desnivelPositivo: record.describe("En metros"),
});

export function overviewRoutes({
  db,
  now,
}: {
  db: Database;
  now: () => Date;
}): RouteDefinition[] {
  return [
    {
      method: "get",
      path: "/estadisticas",
      summary: "Totales, tramos y reparto por actividad de una semana, un mes o un año",
      access: "account",
      query: overviewQuery,
      responses: {
        200: {
          description: "Cifras en metros, segundos y metros por segundo",
          schema: overviewResponse,
        },
      },
      handler: async ({ query, identity }, _req, res) => {
        const { periodo, fecha, actividad, etiqueta } = query as z.infer<typeof overviewQuery>;
        const { id, timeZone } = identity.account;
        const request = { period: periodo, date: fecha, activity: actividad, tags: etiqueta };
        res.json(await overview(db, id, { ...request, timeZone, now: now() }));
      },
    },
    {
      method: "get",
      path: "/estadisticas/records",
      summary: "Rutas propias con mayor distancia, tiempo activo y desnivel positivo",
      access: "account",
      query: recordsQuery,
      responses: {
        200: { description: "Nulo si ninguna ruta tiene un valor", schema: recordsResponse },
      },
      handler: async ({ query, identity }, _req, res) => {
        const { actividad, etiqueta } = query as z.infer<typeof recordsQuery>;
        const filter = { activity: actividad, tags: etiqueta };
        res.json(await records(db, identity.account.id, filter));
      },
    },
  ];
}
