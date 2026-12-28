// Cuentas ficticias y subida de archivos sobre la aplicación real.
import request from "supertest";
import type { Result } from "../../src/imports/import.ts";
import { testContext } from "./context.ts";

export const ANA = "ana@example.org";
export const BERTA = "berta@example.org";
export const ADMIN = "admin@example.org";

export async function importContext() {
  const t = await testContext();
  const ids = {
    ana: await t.seed({ email: ANA }),
    berta: await t.seed({ email: BERTA }),
    admin: await t.seed({ email: ADMIN, role: "administrador" }),
  };
  const cookies = {
    ana: await t.signIn(ANA),
    berta: await t.signIn(BERTA),
    admin: await t.signIn(ADMIN),
  };

  function upload(
    file: Buffer,
    {
      cookie = cookies.ana,
      replace,
      restore,
      userAgent,
      fileName,
      headers = {},
    }: UploadOptions = {},
  ) {
    const pending = request(t.server)
      .post("/api/v1/importaciones")
      .query({
        ...(replace === undefined ? {} : { reemplazar: replace }),
        ...(restore === undefined ? {} : { restaurar: restore }),
      })
      .set("Cookie", cookie)
      .set("Content-Type", "application/octet-stream");
    if (userAgent !== undefined) pending.set("User-Agent", userAgent);
    if (fileName !== undefined) pending.set("X-Nombre-Archivo", encodeURIComponent(fileName));
    for (const [name, value] of Object.entries(headers)) pending.set(name, value);
    return pending.send(file);
  }

  return {
    t,
    ids,
    cookies,
    upload,
    /** Sube un archivo que debe poder leerse y devuelve sus resultados. */
    async results(file: Buffer, options?: UploadOptions): Promise<Result[]> {
      const res = await upload(file, options);
      if (res.status !== 200) throw new Error(`No se pudo importar: ${res.status} ${res.text}`);
      return res.body.resultados as Result[];
    },
    statistics(id: number, query: Record<string, string | number> = {}, cookie = cookies.ana) {
      return request(t.server)
        .get(`/api/v1/rutas/${id}/estadisticas`)
        .query(query)
        .set("Cookie", cookie);
    },
    routes: () => t.db.selectFrom("rutas").selectAll().orderBy("id").execute(),
    files: () => t.db.selectFrom("archivos").selectAll().orderBy("id").execute(),
    /** Borra las rutas y sus archivos, sin tocar las cuentas. */
    async clear() {
      await t.db.deleteFrom("archivos").execute();
      t.lines.length = 0;
    },
  };
}

export interface UploadOptions {
  cookie?: string;
  replace?: number | string;
  restore?: number | string;
  userAgent?: string;
  fileName?: string;
  headers?: Record<string, string>;
}

export type ImportContext = Awaited<ReturnType<typeof importContext>>;
