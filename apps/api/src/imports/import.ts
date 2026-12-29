// Importa un archivo en una cuenta: todo o nada.
import type { Actor } from "../activity/client.ts";
import { type Change, routeChanges } from "../activity/changes.ts";
import type { RouteActivityRow } from "../activity/events.ts";
import { record } from "../activity/record.ts";
import { fillRouteAccessories } from "../accessories/links.ts";
import type { Summary } from "../calculations/statistics.ts";
import { type Activity, millis } from "../calculations/types.ts";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import { fillRouteTags, routeTags } from "../tags/tags.ts";
import { activityColumns, derive } from "../tracks/derived.ts";
import { withAccountLock } from "../tracks/lock.ts";
import { routeNotFound, trashedRoutes, visibleRoutes } from "../tracks/scope.ts";
import { encodeTrace } from "../tracks/trace.ts";
import { destroyExpired, restoreRoutes } from "../tracks/trash.ts";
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
  estado: "importada" | "reemplazada" | "repetida" | "papelera" | "restaurada" | "rechazada";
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

const mismatch = (action: "reemplazar" | "restaurar") =>
  new AppError(409, "ROUTE_MISMATCH", `El archivo no corresponde a la ruta que se quiere ${action}`);

const IN_TRASH: Notice = { codigo: "IN_TRASH", mensaje: "Está en la papelera" };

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

/** Las columnas que proceden del archivo, salvo los datos personales. */
function columns(origin: Origin, { data, summary, thumbnail }: Prepared) {
  const { first, last, firstAt, lastAt } = extremes(data);
  return {
    ...activityColumns(data.activity, { summary, thumbnail }),
    origen: origin,
    app_id: data.appId,
    inicio: toDate(data.start),
    fin: toDate(data.end),
    primer_punto_en: new Date(firstAt),
    ultimo_punto_en: new Date(lastAt),
    primera_lat: first.lat,
    primera_lon: first.lon,
    ultima_lat: last.lat,
    ultima_lon: last.lon,
    tiempo_activo_ms: summary.activeTimeMs,
    tiempo_total_ms: summary.totalTimeMs,
    puntos: data.points.length,
  };
}

async function prepare({ route }: ParsedRoute): Promise<Prepared | undefined> {
  if (!route) return undefined;
  return { data: route, ...derive(route), trace: await pack(encodeTrace(route)) };
}

/** Si la persona corrigió la actividad, las cifras se calculan con la suya. */
function keepingActivity(stored: StoredRoute, prepared: Prepared): Prepared {
  if (!stored.actividad_corregida || stored.actividad === prepared.data.activity) return prepared;
  const data = { ...prepared.data, activity: stored.actividad };
  return { ...prepared, data, ...derive(data) };
}

/** Lo que comparten las escrituras de un mismo archivo. */
function writer(trx: Database, accountId: number, origin: Origin, file: PackedFile, now: Date) {
  let originalId: number | undefined;
  /** El original solo se guarda si alguna ruta lo usa, y una vez. */
  const original = async () =>
    (originalId ??= await saveFile(trx, accountId, "original", file, now));

  const view = async (id: number) =>
    storedView((await findRoute(visibleRoutes(trx, accountId), id))!);

  return {
    async insert(prepared: Prepared): Promise<RouteView> {
      const values = {
        ...columns(origin, prepared),
        nombre: prepared.data.name,
        notas: prepared.data.notes,
        cuenta_id: accountId,
        original_id: await original(),
        trazado_id: await saveFile(trx, accountId, "trazado", prepared.trace, now),
        importada_en: now,
      };
      const { insertId } = await trx.insertInto("rutas").values(values).executeTakeFirstOrThrow();
      const id = Number(insertId);
      await fillRouteTags(trx, accountId, id, prepared.data.tags);
      await fillRouteAccessories(
        trx,
        accountId,
        id,
        prepared.data.activity,
        toDate(prepared.data.start),
      );
      return view(id);
    },
    /** La misma fila: conserva su identificador y lo que haya puesto la persona. */
    async replace(stored: StoredRoute, prepared: Prepared): Promise<RouteView> {
      await trx
        .updateTable("rutas")
        .set({
          ...columns(origin, keepingActivity(stored, prepared)),
          nombre: stored.nombre ?? prepared.data.name,
          notas: stored.notas ?? prepared.data.notes,
          original_id: await original(),
          trazado_id: await saveFile(trx, accountId, "trazado", prepared.trace, now),
        })
        .where("id", "=", stored.id)
        .where("cuenta_id", "=", accountId)
        .execute();
      await fillRouteTags(trx, accountId, stored.id, prepared.data.tags);
      // Después de reapuntar, nunca antes.
      await deleteUnusedFile(trx, accountId, stored.trazado_id);
      await deleteUnusedFile(trx, accountId, stored.original_id);
      return view(stored.id);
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

const inTrash = (index: number, parsed: ParsedRoute, stored: StoredRoute) =>
  result(index, parsed, { estado: "papelera", ruta: storedView(stored), motivo: IN_TRASH });

interface Context {
  trx: Database;
  accountId: number;
  origin: Origin;
  write: Writer;
  now: Date;
  changes: Map<number, Change[]>;
}

async function routeState(trx: Database, accountId: number, id: number) {
  const row = await trx
    .selectFrom("rutas")
    .select(["nombre", "actividad", "notas"])
    .where("id", "=", id)
    .where("cuenta_id", "=", accountId)
    .executeTakeFirst();
  if (!row) return undefined;
  const tags = await routeTags(trx, accountId, id);
  return {
    state: {
      nombre: row.nombre,
      actividad: row.actividad,
      etiquetas: tags.map((tag) => tag.nombre),
    },
    notas: row.notas,
  };
}

/** Reemplaza y guarda los cambios del antes y el después para la entrada. */
async function replaceWithChanges(
  context: Context,
  target: StoredRoute,
  prepared: Prepared,
  index: number,
): Promise<RouteView> {
  const before = await routeState(context.trx, context.accountId, target.id);
  const ruta = await context.write.replace(target, prepared);
  const after = await routeState(context.trx, context.accountId, target.id);
  if (before && after) {
    const cambios = routeChanges(
      before.state,
      after.state,
      before.notas !== after.notas,
    );
    if (cambios.length) context.changes.set(index, cambios);
    else context.changes.delete(index);
  }
  return ruta;
}

/** Importación normal de una ruta: nueva, repetida, borrada o JSON que sustituye a su GPX. */
async function importRoute(
  context: Context,
  index: number,
  parsed: ParsedRoute,
  prepared: Prepared,
): Promise<Result> {
  const { trx, accountId, origin, now } = context;
  const { data } = prepared;
  const avisos = discardedNotices(parsed.discarded);
  const visible = () => visibleRoutes(trx, accountId);
  const trashed = () => trashedRoutes(trx, accountId, now);
  if (origin === "json") {
    const same = await findByAppId(visible(), data.appId!);
    if (same) return repeated(index, parsed, same, origin);
    const deleted = await findByAppId(trashed(), data.appId!);
    if (deleted) return inTrash(index, parsed, deleted);
    const fromGpx = await findByExtremes(visible(), data, "gpx");
    if (fromGpx) {
      const ruta = await replaceWithChanges(context, fromGpx, prepared, index);
      return result(index, parsed, {
        estado: "reemplazada",
        nombre: fromGpx.nombre ?? parsed.name,
        ruta,
        avisos: [REPLACED_GPX, ...avisos],
      });
    }
    const deletedGpx = await findByExtremes(trashed(), data, "gpx");
    if (deletedGpx) return inTrash(index, parsed, deletedGpx);
  } else {
    const same = await findByExtremes(visible(), data);
    if (same) return repeated(index, parsed, same, origin);
    const deleted = await findByExtremes(trashed(), data);
    if (deleted) return inTrash(index, parsed, deleted);
  }
  return result(index, parsed, {
    estado: "importada",
    ruta: await context.write.insert(prepared),
    avisos,
  });
}

/** Otra ruta, visible o borrada, que ya tenga ese identificador de la app. */
async function findAnyByAppId({ trx, accountId, now }: Context, appId: string) {
  return (
    (await findByAppId(visibleRoutes(trx, accountId), appId)) ??
    (await findByAppId(trashedRoutes(trx, accountId, now), appId))
  );
}

/** Si la ruta del archivo es la que se pide reemplazar. Un GPX nunca sustituye a un JSON. */
async function replaces(context: Context, target: StoredRoute, data: ImportedRoute) {
  if (context.origin === "json") {
    const same = await findAnyByAppId(context, data.appId!);
    if (same) return same.id === target.id;
  }
  return target.origen === "gpx" && sameExtremes(target, data);
}

/** Con `replace`, solo se procesan las rutas del archivo que coinciden con esa. */
async function replaceRoute(
  context: Context,
  routes: ParsedRoute[],
  prepared: (Prepared | undefined)[],
  id: number,
): Promise<Result[]> {
  const { trx, accountId, origin } = context;
  const target = await findRoute(visibleRoutes(trx, accountId), id);
  if (!target) throw routeNotFound();
  const results: Result[] = [];
  for (const [index, parsed] of routes.entries()) {
    const route = prepared[index];
    if (!route || !(await replaces(context, target, route.data))) continue;
    if (results.length) {
      const current = (await findRoute(visibleRoutes(trx, accountId), id))!;
      results.push(repeated(index, parsed, current, origin));
      continue;
    }
    results.push(
      result(index, parsed, {
        estado: "reemplazada",
        nombre: target.nombre ?? parsed.name,
        ruta: await replaceWithChanges(context, target, route, index),
        avisos: discardedNotices(parsed.discarded),
      }),
    );
  }
  if (!results.length) throw mismatch("reemplazar");
  return results;
}

/**
 * Saca de la papelera la ruta indicada si el archivo es el suyo. Solo un JSON que
 * sustituye a un GPX cambia algo más.
 */
async function restoreRoute(
  context: Context,
  routes: ParsedRoute[],
  prepared: (Prepared | undefined)[],
  id: number,
): Promise<Result[]> {
  const { trx, accountId, origin, write, now } = context;
  const target = await findRoute(trashedRoutes(trx, accountId, now), id);
  if (!target) throw routeNotFound();
  const updates = origin === "json" && target.origen === "gpx";

  for (const [index, parsed] of routes.entries()) {
    const route = prepared[index];
    if (!route) continue;
    const { data } = route;
    const matches =
      origin === "json" && target.origen === "json"
        ? data.appId === target.app_id
        : sameExtremes(target, data);
    if (!matches) continue;
    // Si otra ruta tiene ya ese identificador, el archivo es de ella.
    if (updates) {
      const same = await findAnyByAppId(context, data.appId!);
      if (same && same.id !== id) continue;
    }
    const before = updates ? await routeState(trx, accountId, id) : undefined;
    await restoreRoutes(trx, accountId, [id], now);
    let ruta: RouteView;
    if (updates) {
      ruta = await write.replace(target, route);
      const after = await routeState(trx, accountId, id);
      if (before && after) {
        const cambios = routeChanges(
          before.state,
          after.state,
          before.notas !== after.notas,
        );
        if (cambios.length) context.changes.set(index, cambios);
        else context.changes.delete(index);
      }
    } else {
      ruta = storedView(target);
    }
    return [
      result(index, parsed, {
        estado: "restaurada",
        nombre: target.nombre ?? parsed.name,
        ruta,
        avisos: updates ? [REPLACED_GPX, ...discardedNotices(parsed.discarded)] : [],
      }),
    ];
  }
  throw mismatch("restaurar");
}

/** Lo que se pide hacer con una ruta concreta, en lugar de importar. */
export interface Target {
  replace?: number | undefined;
  restore?: number | undefined;
}

export interface ImportOptions extends Target {
  actor: Actor;
  archivo?: string | null;
}

function recordRows(
  results: Result[],
  changes: Map<number, Change[]>,
): RouteActivityRow[] {
  return results.map((item): RouteActivityRow => {
    const cambios = changes.get(item.indice) ?? [];
    if (item.ruta) {
      return {
        rutaId: item.ruta.id,
        inicio: new Date(item.ruta.inicio),
        actividad: item.ruta.actividad,
        resultado: item.estado,
        nombre: item.nombre,
        datos: { cambios, motivo: item.motivo, avisos: item.avisos },
      };
    }
    return {
      rutaId: null,
      inicio: null,
      actividad: null,
      resultado: item.estado,
      nombre: item.nombre,
      datos: { cambios, motivo: item.motivo, avisos: item.avisos },
    };
  });
}

export async function importFile(
  db: Database,
  accountId: number,
  content: Buffer,
  now: Date,
  {
    replace,
    restore,
    actor,
    archivo = null,
  }: ImportOptions,
): Promise<ImportResponse> {
  // Todo lo que no necesita la base de datos va antes de la transacción.
  const { origin, routes } = parseFile(content);
  const prepared: (Prepared | undefined)[] = [];
  for (const route of routes) prepared.push(await prepare(route));
  const file = await pack(content);
  const suceso = restore !== undefined ? "restaurar" : replace !== undefined ? "reemplazar" : "importar";

  // Las escrituras de una cuenta van de una en una: no hay duplicados.
  const resultados = await withAccountLock(db, accountId, async (trx) => {
    // Sin esto, el identificador de una caducada impediría importarla como nueva.
    await destroyExpired(trx, accountId, now);
    const write = writer(trx, accountId, origin, file, now);
    const context: Context = {
      trx,
      accountId,
      origin,
      write,
      now,
      changes: new Map(),
    };
    let results: Result[];
    if (restore !== undefined) {
      results = await restoreRoute(context, routes, prepared, restore);
    } else if (replace !== undefined) {
      results = await replaceRoute(context, routes, prepared, replace);
    } else {
      results = [];
      for (const [index, parsed] of routes.entries()) {
        const route = prepared[index];
        results.push(
          route ? await importRoute(context, index, parsed, route) : result(index, parsed, {}),
        );
      }
    }
    await record(trx, accountId, now, {
      tipo: "importacion",
      suceso,
      actor,
      error: results.some((item) => item.estado === "rechazada"),
      archivo,
      datos: { formato: origin },
      rutas: recordRows(results, context.changes),
    });
    return results;
  });
  return { formato: origin, resultados };
}
