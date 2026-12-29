// Las operaciones de accesorios sobre la aplicación real.
import request from "supertest";
import type { Activity } from "../../src/calculations/types.ts";
import { BASE } from "../fixtures/tracks.ts";
import { organizeContext } from "./organize.helpers.ts";

export async function accessoriesContext() {
  const base = await organizeContext();
  const { t } = base;
  const call = (
    method: "get" | "post" | "patch" | "put" | "delete",
    path: string,
    cookie = base.cookies.ana,
  ) => request(t.server)[method](`/api/v1${path}`).set("Cookie", cookie);

  const accessory = (
    method: "get" | "post" | "patch" | "put" | "delete",
    path: string,
    cookie?: string,
  ) => call(method, `/accesorios${path}`, cookie);

  const create = (body: Record<string, unknown> = {}, cookie?: string) =>
    accessory("post", "", cookie).send({
      modelo: "Zapatillas ficticias",
      precioCentimos: 12000,
      adquirido: "2026-01-01",
      ...body,
    });
  async function createOk(body: Record<string, unknown> = {}, cookie?: string) {
    const res = await create(body, cookie);
    if (res.status !== 201) throw new Error(`No creado: ${res.status} ${res.text}`);
    return res.body as Accessory;
  }
  const get = (id: number, cookie?: string) => accessory("get", `/${id}`, cookie);
  const edit = (id: number, body: object, cookie?: string) =>
    accessory("patch", `/${id}`, cookie).send(body);
  const remove = (id: number, cookie?: string) => accessory("delete", `/${id}`, cookie);
  const retire = (id: number, fecha: string, cookie?: string) =>
    call("put", `/accesorios/${id}/retirada`, cookie).send({ fecha });
  const reactivate = (id: number, cookie?: string) =>
    call("delete", `/accesorios/${id}/retirada`, cookie);

  function binary(res: request.Response, done: (error: Error | null, body: Buffer) => void) {
    const chunks: Buffer[] = [];
    res.on("data", (chunk: Buffer) => chunks.push(chunk));
    res.on("end", () => done(null, Buffer.concat(chunks)));
  }
  const photoGet = (id: number, cookie?: string) =>
    request(t.server)
      .get(`/api/v1/accesorios/${id}/foto`)
      .set("Cookie", cookie ?? base.cookies.ana)
      .buffer(true)
      .parse(binary);
  const photoPut = (id: number, data: Buffer, cookie?: string) =>
    request(t.server)
      .put(`/api/v1/accesorios/${id}/foto`)
      .set("Cookie", cookie ?? base.cookies.ana)
      .set("Content-Type", "image/jpeg")
      .send(data);
  const photoRemove = (id: number, cookie?: string) =>
    request(t.server)
      .delete(`/api/v1/accesorios/${id}/foto`)
      .set("Cookie", cookie ?? base.cookies.ana);

  async function list(cookie?: string): Promise<Accessory[]> {
    const res = await accessory("get", "", cookie);
    if (res.status !== 200) throw new Error(`No listado: ${res.status} ${res.text}`);
    return res.body.accesorios as Accessory[];
  }
  async function types(cookie?: string): Promise<AccessoryType[]> {
    const res = await call("get", "/tipos-accesorio", cookie);
    if (res.status !== 200) throw new Error(`No listado: ${res.status} ${res.text}`);
    return res.body.tipos as AccessoryType[];
  }
  const renameType = (id: number, body: object, cookie?: string) =>
    call("patch", `/tipos-accesorio/${id}`, cookie).send(body);
  const removeType = (id: number, cookie?: string) =>
    call("delete", `/tipos-accesorio/${id}`, cookie);
  const batch = (body: object, cookie?: string) =>
    call("post", "/rutas/accesorios", cookie).send(body);
  const previous = (id: number, desde: string, activities: Activity[], cookie?: string) => {
    const query = new URLSearchParams({ desde });
    for (const activity of activities) query.append("actividad", activity);
    return accessory("get", `/${id}/rutas-anteriores?${query}`, cookie);
  };
  const addPrevious = (
    id: number,
    desde: string,
    actividades: Activity[],
    cookie?: string,
  ) => accessory("post", `/${id}/rutas-anteriores`, cookie).send({ desde, actividades });

  /** Rutas guardadas directamente para preparar cifras y recuentos grandes. */
  async function seedRoutes(
    count: number,
    {
      accountId = base.ids.ana,
      actividad = "correr",
      inicio = () => new Date(BASE),
      eliminada = false,
      distancia = 1000,
    }: {
      accountId?: number;
      actividad?: Activity;
      inicio?: (index: number) => Date;
      eliminada?: boolean;
      distancia?: number;
    } = {},
  ): Promise<number[]> {
    const file = async (tipo: "original" | "trazado") =>
      Number(
        (
          await t.db
            .insertInto("archivos")
            .values({ cuenta_id: accountId, tipo, bytes: 1, creado_en: t.now() })
            .executeTakeFirstOrThrow()
        ).insertId,
      );
    const originalId = await file("original");
    const traceId = await file("trazado");
    const max = await t.db
      .selectFrom("rutas")
      .select((eb) => eb.fn.max("id").as("max"))
      .executeTakeFirstOrThrow();
    const first = Number(max.max ?? 0) + 1;
    const ids = Array.from({ length: count }, (_, i) => first + i);
    const rows = ids.map((id, i) => {
      const start = new Date(inicio(i));
      return {
        id,
        cuenta_id: accountId,
        original_id: originalId,
        trazado_id: traceId,
        origen: "gpx" as const,
        actividad,
        nombre: `Ficticia ${id}`,
        inicio: start,
        fin: new Date(start.getTime() + 1000),
        primer_punto_en: start,
        ultimo_punto_en: new Date(start.getTime() + 1000),
        primera_lat: 41,
        primera_lon: -0.3,
        ultima_lat: 41,
        ultima_lon: -0.3,
        distancia,
        velocidad_media: 1,
        velocidad_maxima: 2,
        desnivel_positivo: 0,
        desnivel_negativo: 0,
        tiempo_activo_ms: 1000,
        tiempo_total_ms: 1000,
        puntos: 2,
        puntos_validos: 2,
        calculo_version: 1,
        importada_en: t.now(),
        eliminada_en: eliminada ? t.now() : null,
      };
    });
    for (let offset = 0; offset < rows.length; offset += 100) {
      await t.db.insertInto("rutas").values(rows.slice(offset, offset + 100)).execute();
    }
    return ids;
  }

  return {
    seedRoutes,
    ...base,
    accessory,
    create,
    createOk,
    get,
    edit,
    remove,
    retire,
    reactivate,
    photoGet,
    photoPut,
    photoRemove,
    list,
    types,
    renameType,
    removeType,
    batch,
    previous,
    addPrevious,
    async reset() {
      await base.reset();
      await t.db.deleteFrom("accesorios").execute();
      await t.db.deleteFrom("tipos_accesorio").execute();
      await t.db.deleteFrom("registro").execute();
    },
    entries(accountId = base.ids.ana) {
      return t.db
        .selectFrom("registro")
        .selectAll()
        .where("cuenta_id", "=", accountId)
        .orderBy("id")
        .execute();
    },
    routesOfEntry(entryId: number) {
      return t.db
        .selectFrom("registro_rutas")
        .selectAll()
        .where("entrada_id", "=", entryId)
        .orderBy("posicion")
        .execute();
    },
    async routeAccessories(routeId: number) {
      const rows = await t.db
        .selectFrom("rutas_accesorios")
        .innerJoin("accesorios", "accesorios.id", "rutas_accesorios.accesorio_id")
        .select([
          "accesorios.id",
          "accesorios.modelo",
          "rutas_accesorios.automatico",
        ])
        .where("rutas_accesorios.ruta_id", "=", routeId)
        .orderBy("accesorios.modelo")
        .orderBy("accesorios.id")
        .execute();
      return rows.map((row) => ({
        id: row.id,
        modelo: row.modelo,
        automatico: Boolean(row.automatico),
      }));
    },
    async link(routeId: number, accessoryIds: number[], cookie?: string) {
      await base.edit(routeId, { accesorios: accessoryIds }, cookie).expect(200);
    },
  };
}

export interface Accessory {
  id: number;
  modelo: string;
  descripcion: string | null;
  precioCentimos: number;
  adquirido: string;
  retirado: string | null;
  tipo: { id: number; nombre: string } | null;
  actividades: Activity[];
  fotoEn: string | null;
  rutas: number;
  uso: {
    salidas: number;
    distanciaMetros: number;
    tiempoActivoSegundos: number;
    costePorSalidaCentimos: number | null;
    costePorKmCentimos: number | null;
  };
}

export interface AccessoryType {
  id: number;
  nombre: string;
  accesorios: number;
}

export type AccessoriesContext = Awaited<ReturnType<typeof accessoriesContext>>;
