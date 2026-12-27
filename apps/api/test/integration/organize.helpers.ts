// Las operaciones de edición, etiquetas y papelera sobre la aplicación real.
import request from "supertest";
import { jsonFile, line, type FakePoint } from "../fixtures/tracks.ts";
import { importContext } from "./imports.helpers.ts";

export async function organizeContext() {
  const c = await importContext();
  const call = (
    method: "get" | "post" | "patch" | "delete",
    path: string,
    cookie = c.cookies.ana,
  ) => request(c.t.server)[method](`/api/v1${path}`).set("Cookie", cookie);

  let made = 0;
  /** Una ruta ficticia distinta de todas las anteriores, importada desde JSON. */
  async function route(
    overrides: Record<string, unknown> = {},
    { cookie = c.cookies.ana, points }: { cookie?: string; points?: FakePoint[] } = {},
  ): Promise<number> {
    made += 1;
    const file = jsonFile(points ?? line(61, 2, 1, made * 3600), {
      id: `ficticia-${made}`,
      ...overrides,
    });
    const [result] = await c.results(file, { cookie });
    if (result!.estado !== "importada") throw new Error(`No importada: ${result!.estado}`);
    return result!.ruta!.id;
  }

  return {
    ...c,
    call,
    route,
    get: (path: string, cookie?: string) => call("get", path, cookie),
    edit: (id: number, body: object, cookie?: string) =>
      call("patch", `/rutas/${id}`, cookie).send(body),
    batch: (body: object, cookie?: string) => call("post", "/rutas/etiquetas", cookie).send(body),
    trash: (rutas: number[], cookie?: string) =>
      call("post", "/rutas/papelera", cookie).send({ rutas }),
    restore: (rutas: number[], cookie?: string) =>
      call("post", "/papelera/restaurar", cookie).send({ rutas }),
    async tags(cookie?: string): Promise<{ id: number; nombre: string; rutas: number }[]> {
      return (await call("get", "/etiquetas", cookie)).body.etiquetas;
    },
    async tagId(nombre: string, cookie?: string): Promise<number> {
      const list = (await call("get", "/etiquetas", cookie)).body.etiquetas as {
        id: number;
        nombre: string;
      }[];
      return list.find((tag) => tag.nombre === nombre)!.id;
    },
    /** Nombres de las etiquetas de una ruta del historial. */
    async tagsOf(id: number, cookie?: string): Promise<string[]> {
      const res = await call("get", `/rutas/${id}/estadisticas`, cookie);
      return (res.body.ruta.etiquetas as { nombre: string }[]).map((tag) => tag.nombre);
    },
    row: (id: number) =>
      c.t.db.selectFrom("rutas").selectAll().where("id", "=", id).executeTakeFirst(),
    async reset() {
      await c.clear();
      await c.t.db.deleteFrom("etiquetas").execute();
    },
    /** Adelanta el reloj y vuelve a entrar, porque las sesiones caducan. */
    async advance(ms: number) {
      c.t.advance(ms);
      c.cookies.ana = await c.t.signIn("ana@example.org");
      c.cookies.berta = await c.t.signIn("berta@example.org");
      c.cookies.admin = await c.t.signIn("admin@example.org");
    },
  };
}

export type OrganizeContext = Awaited<ReturnType<typeof organizeContext>>;
