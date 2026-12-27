import { z } from "zod";
import { DISTANCE_STEPS, TIME_STEPS } from "../calculations/splits.ts";
import { ACTIVITIES, millis } from "../calculations/types.ts";
import type { Database } from "../db/database.ts";
import { routeStatistics } from "../tracks/statistics.ts";
import type { RouteDefinition } from "./define.ts";

const params = z.object({ id: z.coerce.number().int().min(1).max(4_294_967_295) });

const DEFAULT_STEP = { distancia: 1000, tiempo: 300 };
const STEPS = { distancia: DISTANCE_STEPS, tiempo: TIME_STEPS };

const query = z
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

const value = z.number().nullable();
const samples = z.array(z.object({ x: z.number(), y: z.number() }));
const response = z.object({
  ruta: z.object({
    id: z.number().int(),
    nombre: z.string().nullable(),
    actividad: z.enum(ACTIVITIES),
    inicio: z.iso.datetime(),
    fin: z.iso.datetime(),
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
  porMinuto: z.array(z.object({ minuto: z.number().int(), metros: z.number() })),
  series: z.object({
    distancia: samples.describe("x: segundos; y: metros"),
    velocidad: samples.describe("x: metros; y: m/s"),
    velocidadTiempo: samples.describe("x: segundos; y: m/s"),
    altitud: samples.describe("x: metros; y: metros"),
    altitudTiempo: samples.describe("x: segundos; y: metros"),
  }),
});

type Statistics = Awaited<ReturnType<typeof routeStatistics>>;

function view({ route, summary, splits, metersPerMinute, series }: Statistics) {
  return {
    ruta: {
      id: route.id,
      nombre: route.nombre,
      actividad: route.actividad,
      inicio: route.inicio.toISOString(),
      fin: route.fin.toISOString(),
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
    porMinuto: metersPerMinute.map((metros, minuto) => ({ minuto, metros })),
    series: {
      distancia: series.distance,
      velocidad: series.speed,
      velocidadTiempo: series.speedByTime,
      altitud: series.altitude,
      altitudTiempo: series.altitudeByTime,
    },
  };
}

export function trackRoutes({ db }: { db: Database }): RouteDefinition[] {
  return [
    {
      method: "get",
      path: "/rutas/:id/estadisticas",
      summary: "Cifras de una ruta propia: resumen, parciales y series",
      access: "account",
      params,
      query,
      responses: {
        200: {
          description: "Cifras en metros, segundos y metros por segundo",
          schema: response,
        },
      },
      handler: async ({ params: path, query: input, identity }, _req, res) => {
        const { id } = path as z.infer<typeof params>;
        const { modo, paso } = input as z.infer<typeof query>;
        const config = { mode: modo, step: paso ?? DEFAULT_STEP[modo] };
        res.json(view(await routeStatistics(db, identity.account.id, id, config)));
      },
    },
  ];
}
