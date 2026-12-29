import { z } from "zod";
import { actorOf } from "../activity/client.ts";
import type { Sample } from "../calculations/series.ts";
import { DISTANCE_STEPS, TIME_STEPS } from "../calculations/splits.ts";
import { ACTIVITIES, millis } from "../calculations/types.ts";
import { MAX_ACCESSORIES } from "../accessories/names.ts";
import { routeAccessories } from "../accessories/links.ts";
import type { Database } from "../db/database.ts";
import { withoutData } from "../db/without-data.ts";
import { MAX_ROUTE_TAGS } from "../tags/names.ts";
import { routeTags } from "../tags/tags.ts";
import { calendar, yearCalendar } from "../tracks/calendar.ts";
import { dayRange } from "../tracks/dates.ts";
import { editRoute } from "../tracks/edit.ts";
import { decodeCursor, listRoutes } from "../tracks/list.ts";
import { MAX_PATH_POINTS } from "../tracks/path.ts";
import { MAX_SEARCH_LENGTH } from "../tracks/search.ts";
import { routePath, routeStatistics } from "../tracks/statistics.ts";
import type { RouteDefinition } from "./define.ts";
import {
  activity,
  cursor,
  id,
  routeName,
  routeNotes,
  routeParams,
  tagFilter,
  tagName,
  tagView,
} from "./fields.ts";

const DEFAULT_STEP = { distancia: 1000, tiempo: 300 };
const STEPS = { distancia: DISTANCE_STEPS, tiempo: TIME_STEPS };

const statisticsQuery = z
  .object({
    modo: z.enum(["distancia", "tiempo"]).default("distancia"),
    paso: z.coerce.number().int().optional(),
  })
  .superRefine(({ modo, paso }, context) => {
    if (paso === undefined || STEPS[modo].includes(paso)) return;
    const unit = modo === "distancia" ? "metros" : "segundos";
    context.addIssue({
      code: "custom",
      path: ["paso"],
      message: `Pasos admitidos, en ${unit}: ${STEPS[modo].join(", ")}`,
    });
  });

/** Los años que admite la base de datos. */
const year = (text: string) => Number(text.slice(0, 4)) >= 1000;
const day = z.iso.date({ abort: true }).refine(year, "El año no es válido");

const search = z
  .string()
  .refine(
    (text) => [...text].length <= MAX_SEARCH_LENGTH,
    `Debe tener como máximo ${MAX_SEARCH_LENGTH} caracteres`,
  )
  .optional();

const listQuery = z
  .object({
    actividad: activity,
    desde: day.optional(),
    hasta: day.optional(),
    texto: search,
    etiqueta: tagFilter,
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

const calendarQuery = z.object({
  mes: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, {
      error: "Debe ser un mes con el formato AAAA-MM",
      abort: true,
    })
    .refine(year, "El año no es válido")
    .optional(),
  actividad: activity,
  texto: search,
  etiqueta: tagFilter,
});

const yearCalendarQuery = z.object({
  anio: z
    .string()
    .regex(/^\d{4}$/, { error: "Debe ser un año de cuatro cifras", abort: true })
    .refine(year, "El año no es válido")
    .optional(),
  actividad: activity,
  texto: search,
  etiqueta: tagFilter,
});

const routeAccessorySchema = z.object({
  id: z.number().int(),
  modelo: z.string(),
  automatico: z.boolean(),
});

const editBody = z
  .strictObject({
    nombre: routeName.optional(),
    notas: routeNotes.optional(),
    actividad: activity,
    etiquetas: z.array(tagName).max(MAX_ROUTE_TAGS).optional(),
    accesorios: z
      .array(id)
      .max(MAX_ACCESSORIES)
      .transform((list) => [...new Set(list)])
      .optional(),
  })
  .refine((body) => Object.values(body).some((field) => field !== undefined), {
    message: "No hay nada que cambiar",
  });

const editResponse = z.object({
  id: z.number().int(),
  nombre: z.string().nullable(),
  notas: z.string().nullable(),
  actividad: z.enum(ACTIVITIES),
  etiquetas: z.array(tagView),
  accesorios: z.array(routeAccessorySchema),
});

const value = z.number().nullable();

const totalsSchema = z.object({
  rutas: z.number().int(),
  distanciaMetros: z.number(),
  tiempoActivoSegundos: z.number(),
  desnivelPositivoMetros: z.number(),
});

export const listedRoute = z.object({
  id: z.number().int(),
  nombre: z.string().nullable(),
  actividad: z.enum(ACTIVITIES),
  inicio: z.iso.datetime(),
  distanciaMetros: z.number(),
  tiempoActivoSegundos: z.number(),
  velocidadMediaTotal: value,
  desnivelPositivoMetros: z.number(),
  miniatura: z
    .array(z.number().int())
    .nullable()
    .describe("Forma del recorrido: x e y alternas, de 0 a 1000"),
  etiquetas: z.array(tagView),
  accesorios: z.array(routeAccessorySchema),
});

const listResponse = z.object({
  rutas: z.array(listedRoute),
  siguiente: z.string().nullable().describe("Referencia para pedir la página siguiente"),
  totales: totalsSchema,
});

const calendarDays = z.array(
  z.object({
    fecha: z.iso.date(),
    rutas: z.number().int(),
    actividades: z.array(z.enum(ACTIVITIES)),
    distanciaMetros: z.number(),
  }),
);

const calendarResponse = z.object({
  mes: z.string(),
  dias: calendarDays,
  totales: totalsSchema,
});

const yearCalendarResponse = z.object({
  anio: z.string(),
  dias: calendarDays,
  totales: totalsSchema,
});

const coordinates = z.tuple([z.number(), z.number()]).describe("Latitud y longitud");
const pathResponse = z.object({
  tramos: z
    .array(z.array(coordinates))
    .describe(`Como máximo ${MAX_PATH_POINTS} puntos entre todos`),
  inicio: coordinates.nullable(),
  fin: coordinates.nullable(),
});

const samples = z.array(
  z.object({ x: z.number(), y: z.number(), lat: z.number(), lon: z.number() }),
);
const statisticsResponse = z.object({
  ruta: z.object({
    id: z.number().int(),
    nombre: z.string().nullable(),
    actividad: z.enum(ACTIVITIES),
    origen: z.enum(["json", "gpx"]),
    inicio: z.iso.datetime(),
    fin: z.iso.datetime(),
    notas: z.string().nullable(),
    etiquetas: z.array(tagView),
    accesorios: z.array(routeAccessorySchema),
  }),
  resumen: z.object({
    distanciaMetros: z.number(),
    tiempoActivoSegundos: z.number(),
    tiempoTotalSegundos: z.number(),
    velocidadMedia: z.number(),
    velocidadMediaTotal: value,
    velocidadMediaMovimiento: value,
    velocidadMaxima: z.number(),
    ritmoMedioSegundosPorKm: value,
    desnivelPositivoMetros: z.number(),
    desnivelNegativoMetros: z.number(),
    altitudMinimaMetros: value,
    altitudMaximaMetros: value,
    puntosValidos: z.number().int(),
  }),
  parciales: z.array(
    z.object({
      numero: z.number().int(),
      distanciaMetros: z.number(),
      duracionSegundos: z.number(),
      velocidadMedia: z.number(),
      altitudMediaMetros: value,
      completo: z.boolean(),
      destacado: z.enum(["masRapido", "masLento"]).nullable(),
    }),
  ),
  parcialesOmitidos: z.boolean(),
  pasoSugerido: z.number().int().nullable(),
  porMinuto: z.array(z.object({ minuto: z.number().int(), metros: z.number() })),
  porMinutoOmitido: z.boolean(),
  series: z.object({
    distancia: samples.describe("x: segundos; y: metros"),
    velocidad: samples.describe("x: metros; y: m/s"),
    velocidadTiempo: samples.describe("x: segundos; y: m/s"),
    altitud: samples.describe("x: metros; y: metros"),
    altitudTiempo: samples.describe("x: segundos; y: metros"),
  }),
});

type Statistics = Awaited<ReturnType<typeof routeStatistics>>;

function view(
  statistics: Statistics,
  etiquetas: z.infer<typeof tagView>[],
  accesorios: z.infer<typeof routeAccessorySchema>[],
) {
  const { route, summary, splits, metersPerMinute, series, points } = statistics;
  const located = (list: Sample[]) =>
    list.map(({ x, y, index }) => ({ x, y, lat: points[index]!.lat, lon: points[index]!.lon }));
  return {
    ruta: {
      id: route.id,
      nombre: route.nombre,
      actividad: route.actividad,
      origen: route.origen,
      inicio: route.inicio.toISOString(),
      fin: route.fin.toISOString(),
      notas: route.notas,
      etiquetas,
      accesorios,
    },
    resumen: {
      distanciaMetros: summary.distance,
      tiempoActivoSegundos: summary.activeTimeMs / 1000,
      tiempoTotalSegundos: summary.totalTimeMs / 1000,
      velocidadMedia: summary.averageSpeed,
      velocidadMediaTotal: summary.overallSpeed,
      velocidadMediaMovimiento: summary.movingSpeed,
      velocidadMaxima: summary.maxSpeed,
      ritmoMedioSegundosPorKm: summary.pace,
      desnivelPositivoMetros: summary.elevationGain,
      desnivelNegativoMetros: summary.elevationLoss,
      altitudMinimaMetros: summary.minAltitude,
      altitudMaximaMetros: summary.maxAltitude,
      puntosValidos: summary.validPoints,
    },
    parciales: splits.map((split) => ({
      numero: split.number,
      distanciaMetros: split.distance,
      duracionSegundos: millis(split.duration) / 1000,
      velocidadMedia: split.speed,
      altitudMediaMetros: split.altitude,
      completo: split.complete,
      destacado: split.highlight,
    })),
    parcialesOmitidos: statistics.splitsOmitted,
    pasoSugerido: statistics.suggestedStep,
    porMinuto: metersPerMinute.map((metros, minuto) => ({ minuto, metros })),
    porMinutoOmitido: statistics.minutesOmitted,
    series: {
      distancia: located(series.distance),
      velocidad: located(series.speed),
      velocidadTiempo: located(series.speedByTime),
      altitud: located(series.altitude),
      altitudTiempo: located(series.altitudeByTime),
    },
  };
}

export function trackRoutes({ db, now }: { db: Database; now: () => Date }): RouteDefinition[] {
  return [
    {
      method: "patch",
      path: "/rutas/:id",
      summary: "Cambiar el nombre, las notas, la actividad o las etiquetas de una ruta propia",
      access: "account",
      params: routeParams,
      body: editBody,
      responses: { 200: { description: "Los datos tras el cambio", schema: editResponse } },
      handler: async ({ params, body, identity }, req, res) => {
        const { id } = params as z.infer<typeof routeParams>;
        const changes = body as z.infer<typeof editBody>;
        res.json(
          await editRoute(
            db,
            identity.account.id,
            id,
            changes,
            actorOf(req),
            now(),
          ).catch(withoutData("guardar la ruta")),
        );
      },
    },
    {
      method: "get",
      path: "/rutas",
      summary: "Rutas propias, de la más reciente a la más antigua, con sus totales",
      access: "account",
      query: listQuery,
      responses: {
        200: { description: "Una página de 25 rutas como máximo", schema: listResponse },
      },
      handler: async ({ query, identity }, _req, res) => {
        const { actividad, desde, hasta, texto, etiqueta, cursor } = query as z.infer<
          typeof listQuery
        >;
        const { id, timeZone } = identity.account;
        const range = dayRange(desde, hasta, timeZone);
        const filter = { activity: actividad, range, text: texto, tags: etiqueta };
        const after = cursor === undefined ? undefined : decodeCursor(cursor);
        res.json(await listRoutes(db, id, filter, after));
      },
    },
    {
      method: "get",
      path: "/rutas/calendario",
      summary: "Días de un mes con rutas propias",
      access: "account",
      query: calendarQuery,
      responses: {
        200: { description: "Días en la zona horaria de la cuenta", schema: calendarResponse },
      },
      handler: async ({ query, identity }, _req, res) => {
        const { mes, actividad, texto, etiqueta } = query as z.infer<typeof calendarQuery>;
        const { id, timeZone } = identity.account;
        const filter = { activity: actividad, text: texto, tags: etiqueta };
        const request = { month: mes, ...filter, timeZone, now: now() };
        res.json(await calendar(db, id, request));
      },
    },
    {
      method: "get",
      path: "/rutas/calendario/anual",
      summary: "Días de un año con rutas propias",
      access: "account",
      query: yearCalendarQuery,
      responses: {
        200: { description: "Días en la zona horaria de la cuenta", schema: yearCalendarResponse },
      },
      handler: async ({ query, identity }, _req, res) => {
        const { anio, actividad, texto, etiqueta } = query as z.infer<typeof yearCalendarQuery>;
        const { id, timeZone } = identity.account;
        const filter = { activity: actividad, text: texto, tags: etiqueta };
        const request = { year: anio, ...filter, timeZone, now: now() };
        res.json(await yearCalendar(db, id, request));
      },
    },
    {
      method: "get",
      path: "/rutas/:id/trazado",
      summary: "Recorrido simplificado de una ruta propia, por tramos",
      access: "account",
      params: routeParams,
      responses: { 200: { description: "Coordenadas para dibujarlo", schema: pathResponse } },
      handler: async ({ params, identity }, _req, res) => {
        const { id } = params as z.infer<typeof routeParams>;
        res.json(await routePath(db, identity.account.id, id));
      },
    },
    {
      method: "get",
      path: "/rutas/:id/estadisticas",
      summary: "Cifras de una ruta propia: resumen, parciales y series",
      access: "account",
      params: routeParams,
      query: statisticsQuery,
      responses: {
        200: {
          description: "Cifras en metros, segundos y metros por segundo",
          schema: statisticsResponse,
        },
      },
      handler: async ({ params, query, identity }, _req, res) => {
        const { id } = params as z.infer<typeof routeParams>;
        const { modo, paso } = query as z.infer<typeof statisticsQuery>;
        const config = { mode: modo, step: paso ?? DEFAULT_STEP[modo] };
        const accountId = identity.account.id;
        const statistics = await routeStatistics(db, accountId, id, config);
        const [etiquetas, accesorios] = await Promise.all([
          routeTags(db, accountId, id),
          routeAccessories(db, accountId, id),
        ]);
        res.json(view(statistics, etiquetas, accesorios));
      },
    },
  ];
}
