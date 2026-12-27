// Importa un archivo en una cuenta: todo o nada.
import { CALCULATION_VERSION, summarize, type Summary } from "../calculations/statistics.ts";
import { validPoints } from "../calculations/summary.ts";
import { type Activity, millis } from "../calculations/types.ts";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import { thumbnail } from "../tracks/thumbnail.ts";
import { encodeTrace } from "../tracks/trace.ts";
import { parseFile } from "./file.ts";
import { deleteUnusedFile, pack, type PackedFile, saveFile } from "./files.ts";
import {
  extremes,
  findByAppId,
  findByExtremes,
  findRoute,
  sameExtremes,
  type StoredRoute,
} from "./match.ts";
import type { ImportedRoute, Notice, Origin, ParsedRoute } from "./model.ts";

export interface RouteView {
  id: number;
  inicio: string;
  actividad: Activity;
  distanciaMetros: number;
  tiempoActivoSegundos: number;
}

export interface Result {
  indice: number;
  nombre: string | null;
  estado: "importada" | "reemplazada" | "repetida" | "rechazada";
  ruta: RouteView | null;
  reemplazable: boolean;
  motivo: Notice | null;
  avisos: Notice[];
}

export interface ImportResponse {
  formato: Origin;
  resultados: Result[];
}

interface Prepared {
  data: ImportedRoute;
  summary: Summary;
  trace: PackedFile;
  thumbnail: string | null;
}

const notFound = () => new AppError(404, "NOT_FOUND", "La ruta no existe");

const mismatch = () =>
  new AppError(409, "ROUTE_MISMATCH", "El archivo no corresponde a la ruta que se quiere reemplazar");

const ALREADY_IMPORTED: Notice = { codigo: "ALREADY_IMPORTED", mensaje: "Ya está importada" };
const BETTER_VERSION: Notice = {
  codigo: "BETTER_VERSION_EXISTS",
  mensaje: "Ya está importada desde el JSON, que tiene más datos",
};
const REPLACED_GPX: Notice = {
  codigo: "REPLACED_GPX",
  mensaje: "Ha reemplazado a la ruta que se importó desde GPX",
};

function discardedNotices(count: number): Notice[] {
  if (!count) return [];
  const points = count === 1 ? "1 punto" : `${count} puntos`;
  return [
    {
      codigo: "POINTS_DISCARDED",
      mensaje: `Se ${count === 1 ? "ha" : "han"} descartado ${points} sin hora o coordenadas válidas`,
    },
  ];
}

const storedView = (stored: StoredRoute): RouteView => ({
  id: stored.id,
  inicio: stored.inicio.toISOString(),
  actividad: stored.actividad,
  distanciaMetros: stored.distancia,
  tiempoActivoSegundos: stored.tiempo_activo_ms / 1000,
});

const toDate = (micros: number) => new Date(millis(micros));

/** Las columnas que proceden del archivo, salvo el nombre. */
function columns(origin: Origin, { data, summary, thumbnail }: Prepared) {
  const { first, last, firstAt, lastAt } = extremes(data);
  return {
    origen: origin,
    app_id: data.appId,
    actividad: data.activity,
    inicio: toDate(data.start),
    fin: toDate(data.end),
    primer_punto_en: new Date(firstAt),
    ultimo_punto_en: new Date(lastAt),
    primera_lat: first.lat,
    primera_lon: first.lon,
    ultima_lat: last.lat,
    ultima_lon: last.lon,
    distancia: summary.distance,
    velocidad_media: summary.averageSpeed,
    velocidad_maxima: summary.maxSpeed,
    desnivel_positivo: summary.elevationGain,
    desnivel_negativo: summary.elevationLoss,
    velocidad_media_total: summary.overallSpeed,
    velocidad_media_movimiento: summary.movingSpeed,
    altitud_minima: summary.minAltitude,
    altitud_maxima: summary.maxAltitude,
    tiempo_activo_ms: summary.activeTimeMs,
    tiempo_total_ms: summary.totalTimeMs,
    puntos: data.points.length,
    puntos_validos: summary.validPoints,
    calculo_version: CALCULATION_VERSION,
    miniatura: thumbnail,
  };
}

async function prepare({ route }: ParsedRoute): Promise<Prepared | undefined> {
  if (!route) return undefined;
  const shape = thumbnail(validPoints(route.points, route.activity));
  return {
    data: route,
    summary: summarize(route),
    trace: await pack(encodeTrace(route)),
    thumbnail: shape && JSON.stringify(shape),
  };
}

/** Lo que comparten las escrituras de un mismo archivo. */
function writer(trx: Database, accountId: number, origin: Origin, file: PackedFile, now: Date) {
  let originalId: number | undefined;
  /** El original solo se guarda si alguna ruta lo usa, y una vez. */
  const original = async () =>
    (originalId ??= await saveFile(trx, accountId, "original", file, now));

  return {
    async insert(prepared: Prepared): Promise<RouteView> {
      const values = {
        ...columns(origin, prepared),
        nombre: prepared.data.name,
        cuenta_id: accountId,
        original_id: await original(),
        trazado_id: await saveFile(trx, accountId, "trazado", prepared.trace, now),
        importada_en: now,
      };
      const { insertId } = await trx.insertInto("rutas").values(values).executeTakeFirstOrThrow();
      return storedView((await findRoute(trx, accountId, Number(insertId)))!);
    },
    /** La misma fila: conserva su identificador, su nombre y lo que no sea del archivo. */
    async replace(stored: StoredRoute, prepared: Prepared): Promise<RouteView> {
      await trx
        .updateTable("rutas")
        .set({
          ...columns(origin, prepared),
          nombre: stored.nombre ?? prepared.data.name,
          original_id: await original(),
          trazado_id: await saveFile(trx, accountId, "trazado", prepared.trace, now),
        })
        .where("id", "=", stored.id)
        .where("cuenta_id", "=", accountId)
        .execute();
      // Después de reapuntar, nunca antes.
      await deleteUnusedFile(trx, accountId, stored.trazado_id);
      await deleteUnusedFile(trx, accountId, stored.original_id);
      return storedView((await findRoute(trx, accountId, stored.id))!);
    },
  };
}

type Writer = ReturnType<typeof writer>;

function result(index: number, parsed: ParsedRoute, values: Partial<Result>): Result {
  return {
    indice: index,
    nombre: parsed.name,
    estado: "rechazada",
    ruta: null,
    reemplazable: false,
    motivo: parsed.rejection ?? null,
    avisos: [],
    ...values,
  };
}

const repeated = (index: number, parsed: ParsedRoute, stored: StoredRoute, origin: Origin) => {
  const better = origin === "gpx" && stored.origen === "json";
  return result(index, parsed, {
    estado: "repetida",
    ruta: storedView(stored),
    reemplazable: !better,
    motivo: better ? BETTER_VERSION : ALREADY_IMPORTED,
  });
};

/** Importación normal de una ruta: nueva, repetida o JSON que sustituye a su GPX. */
async function importRoute(
  trx: Database,
  accountId: number,
  origin: Origin,
  write: Writer,
  index: number,
  parsed: ParsedRoute,
  prepared: Prepared,
): Promise<Result> {
  const { data } = prepared;
  const avisos = discardedNotices(parsed.discarded);
  if (origin === "json") {
    const same = await findByAppId(trx, accountId, data.appId!);
    if (same) return repeated(index, parsed, same, origin);
    const fromGpx = await findByExtremes(trx, accountId, data, "gpx");
    if (fromGpx) {
      const ruta = await write.replace(fromGpx, prepared);
      return result(index, parsed, {
        estado: "reemplazada",
        nombre: fromGpx.nombre,
        ruta,
        avisos: [REPLACED_GPX, ...avisos],
      });
    }
  } else {
    const same = await findByExtremes(trx, accountId, data);
    if (same) return repeated(index, parsed, same, origin);
  }
  return result(index, parsed, { estado: "importada", ruta: await write.insert(prepared), avisos });
}

/** Si la ruta del archivo es la que se pide reemplazar. Un GPX nunca sustituye a un JSON. */
async function replaces(
  trx: Database,
  accountId: number,
  origin: Origin,
  target: StoredRoute,
  data: ImportedRoute,
): Promise<boolean> {
  if (origin === "json") {
    const same = await findByAppId(trx, accountId, data.appId!);
    if (same) return same.id === target.id;
  }
  return target.origen === "gpx" && sameExtremes(target, data);
}

/** Con `replace`, solo se procesan las rutas del archivo que coinciden con esa. */
async function replaceRoute(
  trx: Database,
  accountId: number,
  origin: Origin,
  write: Writer,
  routes: ParsedRoute[],
  prepared: (Prepared | undefined)[],
  id: number,
): Promise<Result[]> {
  const target = await findRoute(trx, accountId, id);
  if (!target) throw notFound();
  const results: Result[] = [];
  for (const [index, parsed] of routes.entries()) {
    const route = prepared[index];
    if (!route || !(await replaces(trx, accountId, origin, target, route.data))) continue;
    if (results.length) {
      results.push(repeated(index, parsed, (await findRoute(trx, accountId, id))!, origin));
      continue;
    }
    results.push(
      result(index, parsed, {
        estado: "reemplazada",
        nombre: target.nombre ?? parsed.name,
        ruta: await write.replace(target, route),
        avisos: discardedNotices(parsed.discarded),
      }),
    );
  }
  if (!results.length) throw mismatch();
  return results;
}

export async function importFile(
  db: Database,
  accountId: number,
  content: Buffer,
  now: Date,
  replace?: number,
): Promise<ImportResponse> {
  // Todo lo que no necesita la base de datos va antes de la transacción.
  const { origin, routes } = parseFile(content);
  const prepared: (Prepared | undefined)[] = [];
  for (const route of routes) prepared.push(await prepare(route));
  const file = await pack(content);

  const resultados = await db
    .transaction()
    .setIsolationLevel("read committed")
    .execute(async (trx) => {
      // Las importaciones de una cuenta van de una en una: no hay duplicados.
      await trx
        .selectFrom("cuentas")
        .select("id")
        .where("id", "=", accountId)
        .forUpdate()
        .execute();
      const write = writer(trx, accountId, origin, file, now);
      if (replace !== undefined) {
        return replaceRoute(trx, accountId, origin, write, routes, prepared, replace);
      }
      const results: Result[] = [];
      for (const [index, parsed] of routes.entries()) {
        const route = prepared[index];
        results.push(
          route
            ? await importRoute(trx, accountId, origin, write, index, parsed, route)
            : result(index, parsed, {}),
        );
      }
      return results;
    });
  return { formato: origin, resultados };
}
