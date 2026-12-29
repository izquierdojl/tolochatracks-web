import { get as httpGet, request as httpRequest, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { sql } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { recoverAdmin } from "../../src/accounts/recovery.ts";
import { resetAdminCommand } from "../../src/reset-admin-command.ts";
import { jpeg } from "../fixtures/jpeg.ts";
import { gpxFile, line } from "../fixtures/tracks.ts";
import { memoryLogger } from "../helpers.ts";
import { cookieOf, PASSWORD } from "./context.ts";
import { type ActivityContext, activityContext } from "./activity.helpers.ts";

let c: ActivityContext;

beforeAll(async () => {
  c = await activityContext();
});
afterAll(() => c.t.close());
beforeEach(() => c.reset());

const WEB_UA = "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0";
const ADMIN_EMAIL = "admin@example.org";

const clearRegistry = async () => {
  await c.t.drain();
  await c.t.db.deleteFrom("registro").execute();
};

const enter = (
  email = "ana@example.org",
  password = PASSWORD,
  { userAgent, headers = {} }: { userAgent?: string; headers?: Record<string, string> } = {},
) => {
  const req = request(c.t.server).post("/api/v1/sesion");
  if (userAgent !== undefined) req.set("User-Agent", userAgent);
  for (const [name, value] of Object.entries(headers)) req.set(name, value);
  return req.send({ correo: email, clave: password });
};

const logout = (cookie: string, userAgent = WEB_UA) =>
  request(c.t.server).delete("/api/v1/sesion").set("Cookie", cookie).set("User-Agent", userAgent);

/** Envía la petición entera y corta en cuanto el servidor la ha leído, sin esperar la respuesta. */
async function cutOff(method: "POST" | "DELETE", headers: Record<string, string>, body = "") {
  const { port } = c.t.server.address() as AddressInfo;
  let finished = false;
  await new Promise<void>((resolve) => {
    const client = httpRequest({
      host: "127.0.0.1",
      port,
      path: "/api/v1/sesion",
      method,
      headers: { ...headers, "Content-Length": String(Buffer.byteLength(body)) },
    });
    c.t.server.once("request", (req: NodeJS.ReadableStream, res: ServerResponse) => {
      res.once("finish", () => (finished = true));
      res.once("close", () => resolve());
      if (body) req.once("end", () => client.destroy());
      else client.destroy();
    });
    client.on("error", () => {});
    client.end(body);
  });
  expect(finished).toBe(false);
}

describe("Registro de los accesos", () => {
  it("Contraseña errónea y conexión cortada: el intento se anota aunque no espere la respuesta", async () => {
    await cutOff(
      "POST",
      { "Content-Type": "application/json", "User-Agent": WEB_UA },
      JSON.stringify({ correo: "ana@example.org", clave: "no-es-la-clave" }),
    );

    await expect.poll(async () => (await c.entries()).length).toBe(1);
    expect((await c.entries())[0]).toMatchObject({
      suceso: "rechazado",
      error: 1,
      ip: "127.0.0.1",
      navegador: WEB_UA,
    });
  });

  it("Cierre de sesión y conexión cortada: se anota con su IP", async () => {
    await cutOff("DELETE", { Cookie: c.cookies.ana, "User-Agent": WEB_UA });

    await expect.poll(async () => (await c.entries()).length).toBe(1);
    expect((await c.entries())[0]).toMatchObject({ suceso: "salida", ip: "127.0.0.1" });
  });

  it("Acceso correcto y cierre: dos entradas con su IP y su navegador", async () => {
    const login = await enter("ana@example.org", PASSWORD, { userAgent: WEB_UA });
    expect(login.status).toBe(200);
    const cookie = cookieOf(login);
    expect((await logout(cookie)).status).toBe(204);
    await c.t.drain();

    const entries = await c.entries();
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({
      tipo: "acceso",
      suceso: "entrada",
      origen: "web",
      error: 0,
      ip: "127.0.0.1",
      navegador: WEB_UA,
    });
    expect(entries[1]).toMatchObject({
      tipo: "acceso",
      suceso: "salida",
      origen: "web",
      error: 0,
      ip: "127.0.0.1",
      navegador: WEB_UA,
    });
    const dump = JSON.stringify(entries);
    expect(dump).not.toContain(PASSWORD);
    expect(dump).not.toContain(cookie.split("=")[1]!);
  });

  it("Contraseña errónea: la dueña ve el intento como error con la IP y el navegador de quien falló", async () => {
    const attacker = "Mozilla/5.0 (Windows NT 10.0) Firefox/140.0";
    expect((await enter("ana@example.org", "no-es-la-clave", { userAgent: attacker })).status).toBe(401);
    expect((await enter("ana@example.org", PASSWORD, { userAgent: WEB_UA })).status).toBe(200);
    await c.t.drain();

    const entries = await c.entries();
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({
      suceso: "rechazado",
      error: 1,
      ip: "127.0.0.1",
      navegador: attacker,
    });
    expect(JSON.parse(entries[0]!.datos!)).toMatchObject({ motivo: "CLAVE" });
    const list = await c.list();
    const visible = list.body.entradas.find((entry: { suceso: string }) => entry.suceso === "rechazado");
    expect(visible).toMatchObject({ error: true, navegador: attacker });
  });

  it("Espera por demasiados fallos: cinco entradas y la última indica que empieza la espera", async () => {
    for (let i = 0; i < 5; i++) {
      expect((await enter("ana@example.org", "no-es-la-clave", { userAgent: WEB_UA })).status).toBe(401);
    }
    for (let i = 0; i < 10; i++) {
      expect((await enter("ana@example.org", PASSWORD, { userAgent: WEB_UA })).status).toBe(429);
    }
    await c.t.drain();

    const entries = await c.entries();
    expect(entries).toHaveLength(5);
    const reasons = entries.map((entry) => JSON.parse(entry.datos!));
    expect(reasons.slice(0, 4)).toEqual(
      Array.from({ length: 4 }, () => ({ motivo: "CLAVE" })),
    );
    expect(reasons[4]).toEqual({ motivo: "CLAVE", espera: true });
  });

  it("Cuenta desactivada o temporal caducada: la entrada indica ese motivo", async () => {
    await c.t.db.updateTable("cuentas").set({ activa: false }).where("id", "=", c.ids.berta).execute();
    await c.t.seed({
      email: "temporal@example.org",
      temporary: true,
      expiresAt: new Date(c.t.now().getTime() - 1000),
    });

    expect((await enter("berta@example.org", PASSWORD, { userAgent: WEB_UA })).status).toBe(403);
    expect((await enter("temporal@example.org", PASSWORD, { userAgent: WEB_UA })).status).toBe(403);
    await c.t.drain();

    const berta = (await c.entries(c.ids.berta)).find((entry) => entry.suceso === "rechazado")!;
    const temporal = (
      await c.t.db
        .selectFrom("registro")
        .selectAll()
        .where("cuenta_id", "=", (
          await c.t.db.selectFrom("cuentas").select("id").where("correo", "=", "temporal@example.org").executeTakeFirstOrThrow()
        ).id)
        .execute()
    ).find((entry) => entry.suceso === "rechazado")!;
    expect(JSON.parse(berta.datos!)).toMatchObject({ motivo: "DESACTIVADA" });
    expect(JSON.parse(temporal.datos!)).toMatchObject({ motivo: "CADUCADA" });
    expect(berta).toMatchObject({ error: 1, ip: "127.0.0.1", navegador: WEB_UA });
    await c.t.db.updateTable("cuentas").set({ activa: true }).where("id", "=", c.ids.berta).execute();
  });

  it("Cambiar la contraseña: entrada sin ninguna de las dos contraseñas", async () => {
    const before = (await c.t.account("ana@example.org"))!;
    const nueva = "carrascas-en-la-umbria";
    try {
      const res = await request(c.t.server)
        .put("/api/v1/cuenta/clave")
        .set("Cookie", c.cookies.ana)
        .set("User-Agent", WEB_UA)
        .send({ actual: PASSWORD, nueva });
      expect(res.status).toBe(204);

      const [entry] = await c.entries();
      expect(entry).toMatchObject({
        tipo: "acceso",
        suceso: "clave_cambiada",
        origen: "web",
        ip: "127.0.0.1",
        navegador: WEB_UA,
      });
      expect(JSON.stringify(entry)).not.toContain(PASSWORD);
      expect(JSON.stringify(entry)).not.toContain(nueva);
    } finally {
      await c.t.db
        .updateTable("cuentas")
        .set({
          clave_hash: before.clave_hash,
          clave_temporal: Boolean(before.clave_temporal),
          clave_caduca_en: before.clave_caduca_en,
        })
        .where("id", "=", c.ids.ana)
        .execute();
    }
  });

  it("Proxy no declarado en el registro: guarda la dirección real de la conexión", async () => {
    const res = await enter("ana@example.org", "no-es-la-clave", {
      userAgent: WEB_UA,
      headers: { "X-Forwarded-For": "203.0.113.77" },
    });
    expect(res.status).toBe(401);
    await c.t.drain();

    const [entry] = await c.entries();
    expect(entry).toMatchObject({ ip: "127.0.0.1", navegador: WEB_UA });
    expect(entry!.ip).not.toBe("203.0.113.77");
  });

  it("La app usa su propio origen en los accesos", async () => {
    await enter("ana@example.org", PASSWORD, { userAgent: "TolochaTracks/0.14.0" });
    await c.t.drain();

    const [entry] = await c.entries();
    expect(entry).toMatchObject({ origen: "app", navegador: "TolochaTracks/0.14.0" });
  });
});

describe("Accesos sin revelar cuentas", () => {
  it("Correo sin cuenta: misma respuesta que una contraseña errónea y sin entrada", async () => {
    const unknown = await enter("nadie@example.org", "no-es-la-clave", { userAgent: WEB_UA });
    await c.t.drain();
    expect(await c.entries()).toEqual([]);

    const wrong = await enter("ana@example.org", "no-es-la-clave", { userAgent: WEB_UA });
    await c.t.drain();

    expect(unknown.status).toBe(wrong.status);
    expect(unknown.body).toEqual(wrong.body);
    expect(await c.entries()).toHaveLength(1);
  });

  it("Registro lento: la respuesta no espera a que se guarde la entrada", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    let locked!: () => void;
    const holding = new Promise<void>((resolve) => (locked = resolve));
    const lock = c.t.db.transaction().execute(async (trx) => {
      await trx.selectFrom("cuentas").select("id").where("id", "=", c.ids.ana).forUpdate().execute();
      locked();
      await gate;
    });
    await holding;
    const started = Date.now();
    const res = await enter("ana@example.org", "no-es-la-clave", { userAgent: WEB_UA });
    const elapsed = Date.now() - started;
    release();
    await lock;
    await c.t.drain();

    expect(res.status).toBe(401);
    expect(elapsed).toBeLessThan(2000);
    expect(await c.entries()).toHaveLength(1);
  });
});

describe("Registro de la cuenta", () => {
  it("Cambiar las preferencias: una entrada con el antes y el después de ambos datos", async () => {
    const before = (await c.t.account("ana@example.org"))!;
    const res = await request(c.t.server)
      .patch("/api/v1/cuenta")
      .set("Cookie", c.cookies.ana)
      .set("User-Agent", WEB_UA)
      .send({ nombre: "Ana del Pinar", zonaHoraria: "Atlantic/Canary" });
    expect(res.status).toBe(200);

    const entries = await c.entries();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ tipo: "cuenta", suceso: "datos", origen: "web", ip: null, navegador: null });
    expect(JSON.parse(entries[0]!.datos!)).toEqual({
      cambios: [
        { campo: "nombre", antes: before.nombre, despues: "Ana del Pinar" },
        { campo: "zonaHoraria", antes: before.zona_horaria, despues: "Atlantic/Canary" },
      ],
    });
    // Guardar lo mismo otra vez no crea otra entrada.
    await request(c.t.server)
      .patch("/api/v1/cuenta")
      .set("Cookie", c.cookies.ana)
      .send({ nombre: "Ana del Pinar", zonaHoraria: "Atlantic/Canary" });
    expect(await c.entries()).toHaveLength(1);
  });

  it("Cambiar y quitar el avatar: guardar, quitar y volver a quitar deja dos entradas y ninguna imagen", async () => {
    const image = jpeg({ scan: Buffer.from("avatar-ficticio-secreto") });
    const put = await request(c.t.server)
      .put("/api/v1/cuenta/avatar")
      .set("Cookie", c.cookies.ana)
      .set("User-Agent", WEB_UA)
      .set("Content-Type", "image/jpeg")
      .send(image);
    expect(put.status).toBe(200);
    const del = () =>
      request(c.t.server)
        .delete("/api/v1/cuenta/avatar")
        .set("Cookie", c.cookies.ana)
        .set("User-Agent", WEB_UA);
    expect((await del()).status).toBe(200);
    expect((await del()).status).toBe(200);

    const entries = await c.entries();
    expect(entries.map((entry) => entry.suceso)).toEqual(["avatar", "avatar_quitado"]);
    expect(entries.every((entry) => entry.tipo === "cuenta" && entry.origen === "web")).toBe(true);
    expect(JSON.stringify(entries)).not.toContain("avatar-ficticio");
    expect(JSON.stringify(entries)).not.toContain(image.subarray(0, 10).toString("hex"));
  });
});

describe("Acciones de un administrador", () => {
  it("Contraseña temporal: la dueña ve que la puso un administrador, sin identidad, IP ni contraseña", async () => {
    const before = (await c.t.account("ana@example.org"))!;
    try {
      const res = await request(c.t.server)
        .post(`/api/v1/cuentas/${c.ids.ana}/clave-temporal`)
        .set("Cookie", c.cookies.admin)
        .set("User-Agent", WEB_UA);
      expect(res.status).toBe(200);
      const temporary = res.body.claveTemporal as string;
      const entries = await c.entries();
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({
        tipo: "acceso",
        suceso: "clave_temporal",
        origen: "administracion",
        ip: null,
        navegador: null,
      });
      const dump = JSON.stringify(entries);
      expect(dump).not.toContain(temporary);
      expect(dump).not.toContain(ADMIN_EMAIL);
      expect(dump).not.toContain(c.cookies.admin.split("=")[1]!);
      expect(dump).not.toContain(WEB_UA);
    } finally {
      await c.t.db
        .updateTable("cuentas")
        .set({
          clave_hash: before.clave_hash,
          clave_temporal: Boolean(before.clave_temporal),
          clave_caduca_en: before.clave_caduca_en,
        })
        .where("id", "=", c.ids.ana)
        .execute();
    }
  });

  it("Correo, rol y estado: cada cambio con sus valores anteriores y nuevos", async () => {
    try {
      const patch = (body: object) =>
        request(c.t.server)
          .patch(`/api/v1/cuentas/${c.ids.ana}`)
          .set("Cookie", c.cookies.admin)
          .set("User-Agent", WEB_UA)
          .send(body);
      expect(
        (await patch({ correo: "ana.nueva@example.org", rol: "administrador", activa: false })).status,
      ).toBe(200);
      expect((await patch({ activa: true })).status).toBe(200);

      const entries = await c.entries();
      expect(entries.map((entry) => entry.suceso)).toEqual(["datos", "desactivada", "reactivada"]);
      expect(JSON.parse(entries[0]!.datos!)).toEqual({
        cambios: [
          { campo: "correo", antes: "ana@example.org", despues: "ana.nueva@example.org" },
          { campo: "rol", antes: "persona", despues: "administrador" },
        ],
      });
      for (const entry of entries) {
        expect(entry.origen).toBe("administracion");
        expect(entry.ip).toBeNull();
        expect(entry.navegador).toBeNull();
      }
      const dump = JSON.stringify(entries);
      expect(dump).not.toContain(ADMIN_EMAIL);
      expect(dump).not.toContain(WEB_UA);
    } finally {
      await c.t.db
        .updateTable("cuentas")
        .set({ correo: "ana@example.org", rol: "persona", activa: true })
        .where("id", "=", c.ids.ana)
        .execute();
    }
  });

  it("Correo propio del administrador: su entrada indica el origen de su petición", async () => {
    try {
      const res = await request(c.t.server)
        .patch(`/api/v1/cuentas/${c.ids.admin}`)
        .set("Cookie", c.cookies.admin)
        .set("User-Agent", WEB_UA)
        .send({ correo: "jefa@example.org" });
      expect(res.status).toBe(200);

      const entries = await c.entries(c.ids.admin);
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({
        tipo: "cuenta",
        suceso: "datos",
        origen: "web",
        ip: null,
        navegador: null,
      });
      expect(JSON.parse(entries[0]!.datos!).cambios).toEqual([
        { campo: "correo", antes: ADMIN_EMAIL, despues: "jefa@example.org" },
      ]);
    } finally {
      // Se devuelve el correo para que los siguientes tests puedan entrar.
      await c.t.db
        .updateTable("cuentas")
        .set({ correo: ADMIN_EMAIL })
        .where("id", "=", c.ids.admin)
        .execute();
    }
  });

  it("Recuperación desde el servidor en el registro: origen sistema", async () => {
    const before = (await c.t.account(ADMIN_EMAIL))!;
    const env = {
      DB_HOST: c.t.temp.config.db.host,
      DB_PORT: String(c.t.temp.config.db.port),
      DB_NAME: c.t.temp.config.db.name,
      DB_USER: c.t.temp.config.db.user,
      DB_PASSWORD: c.t.temp.config.db.password,
    };
    try {
      const { logger } = memoryLogger();
      expect(await resetAdminCommand([ADMIN_EMAIL], env, logger)).toBe(0);

      const entries = await c.entries(c.ids.admin);
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({
        tipo: "acceso",
        suceso: "clave_recuperada",
        origen: "sistema",
        ip: null,
        navegador: null,
      });
      const dump = JSON.stringify(entries);
      expect(dump).not.toContain(PASSWORD);
    } finally {
      await c.t.db
        .updateTable("cuentas")
        .set({
          clave_hash: before.clave_hash,
          clave_temporal: Boolean(before.clave_temporal),
          clave_caduca_en: before.clave_caduca_en,
          activa: true,
        })
        .where("id", "=", c.ids.admin)
        .execute();
    }
  });
});

describe("Registro de las descargas", () => {
  const download = (id: number, format: "gpx" | "json" | "original", cookie = c.cookies.ana) =>
    request(c.t.server)
      .get(`/api/v1/rutas/${id}/${format}`)
      .set("Cookie", cookie)
      .set("User-Agent", WEB_UA)
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => done(null, Buffer.concat(chunks)));
      });

  it("Descargar los tres formatos: tres entradas con la ruta y el formato de cada una", async () => {
    const id = await c.route({ nombre: "Senda" });
    await clearRegistry();

    for (const format of ["gpx", "json", "original"] as const) {
      expect((await download(id, format)).status).toBe(200);
    }
    await c.t.drain();

    const entries = await c.entries();
    expect(entries.map((entry) => entry.suceso)).toEqual(["gpx", "json", "original"]);
    for (const entry of entries) {
      expect(entry).toMatchObject({ tipo: "descarga", origen: "web", error: 0 });
      const [row] = await c.routesOf(entry.id);
      expect(row).toMatchObject({ ruta_id: id, nombre: "Senda", actividad: "correr" });
      expect(row!.inicio).toEqual(expect.any(Date));
    }
  });

  it("Descarga rechazada: no se crea ninguna entrada en ninguna de las dos cuentas", async () => {
    const own = await c.route();
    const foreign = await c.route({}, { cookie: c.cookies.berta });
    await clearRegistry();

    for (const format of ["gpx", "json", "original"] as const) {
      expect((await download(999_999, format)).status).toBe(404);
      expect((await download(foreign, format)).status).toBe(404);
    }
    await c.t.drain();

    expect(await c.entries(c.ids.ana)).toEqual([]);
    expect(await c.entries(c.ids.berta)).toEqual([]);
    expect(own).toBeGreaterThan(0);
  });

  it("Descarga interrumpida: no se anota", async () => {
    const id = await c.route({}, { cookie: c.cookies.ana, points: line(2000) });
    await clearRegistry();
    const { port } = c.t.server.address() as AddressInfo;

    await new Promise<void>((resolve) => {
      const pending = httpGet(
        {
          host: "127.0.0.1",
          port,
          path: `/api/v1/rutas/${id}/gpx`,
          headers: { Cookie: c.cookies.ana },
        },
        (res) => res.once("data", () => pending.destroy()),
      );
      pending.on("error", () => {});
      pending.on("close", () => resolve());
    });
    await new Promise((resolve) => setTimeout(resolve, 200));
    await c.t.drain();

    expect(await c.entries()).toEqual([]);
  });
});

describe("Integridad del registro", () => {
  it("Fallo al anotar un cambio: edición, importación y contraseña fallan sin cambiar nada", async () => {
    const id = await c.route({ nombre: "Senda" });
    const beforeRoute = await c.row(id);
    const beforeRoutes = await c.routes();
    const beforeFiles = await c.files();
    const beforeAccount = await c.t.account("ana@example.org");
    await clearRegistry();
    await sql`CREATE TRIGGER fallo_registro BEFORE INSERT ON registro FOR EACH ROW
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'fallo-secreto'`.execute(c.t.db);
    try {
      const edit = await c.edit(id, { nombre: "Otro nombre" });
      expect(edit.status).toBe(500);
      expect(await c.row(id)).toEqual(beforeRoute);

      const upload = await c.upload(gpxFile([{ segments: [line(61, 2, 1, 3600)] }]));
      expect(upload.status).toBe(500);
      await c.t.drain();
      expect(await c.routes()).toEqual(beforeRoutes);
      expect(await c.files()).toEqual(beforeFiles);

      const cambio = await request(c.t.server)
        .put("/api/v1/cuenta/clave")
        .set("Cookie", c.cookies.ana)
        .send({ actual: PASSWORD, nueva: "carrascas-en-la-umbria" });
      expect(cambio.status).toBe(500);
      expect(await c.t.account("ana@example.org")).toEqual(beforeAccount);
      expect(c.t.lines.join("\n")).not.toContain("fallo-secreto");
    } finally {
      await sql`DROP TRIGGER fallo_registro`.execute(c.t.db);
    }
  });

  it("Fallo al anotar un acceso: la persona entra y recibe el archivo, y el servidor lo indica", async () => {
    const id = await c.route();
    await clearRegistry();
    await sql`CREATE TRIGGER fallo_registro BEFORE INSERT ON registro FOR EACH ROW
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'fallo-secreto'`.execute(c.t.db);
    try {
      const login = await enter("ana@example.org", PASSWORD, { userAgent: WEB_UA });
      expect(login.status).toBe(200);
      const cookie = cookieOf(login);
      const file = await request(c.t.server)
        .get(`/api/v1/rutas/${id}/gpx`)
        .set("Cookie", cookie)
        .buffer(true)
        .parse((res, done) => {
          const chunks: Buffer[] = [];
          res.on("data", (chunk: Buffer) => chunks.push(chunk));
          res.on("end", () => done(null, Buffer.concat(chunks)));
        });
      expect(file.status).toBe(200);
      await c.t.drain();

      const lines = c.t.lines.join("\n");
      expect(lines).toContain("No se pudo anotar la actividad");
      expect(lines).not.toContain("ana@example.org");
      expect(lines).not.toContain(PASSWORD);
      expect(lines).not.toContain("fallo-secreto");
    } finally {
      await sql`DROP TRIGGER fallo_registro`.execute(c.t.db);
    }
  });

  it("Registros técnicos: si falla la base de datos, no contienen los datos de las entradas", async () => {
    const id = await c.route({ nombre: "Senda" });
    await clearRegistry();
    await sql`CREATE TRIGGER fallo_registro BEFORE INSERT ON registro FOR EACH ROW
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'nombre-secreto-ruta notas-secretas 203.0.113.9 navegador-secreto'`.execute(c.t.db);
    try {
      await c.edit(id, {
        nombre: "nombre-secreto-ruta",
        notas: "notas-secretas",
        etiquetas: ["etiqueta-secreta"],
      });
      await enter("ana@example.org", "clave-secreta-erronea", {
        userAgent: "navegador-secreto",
        headers: { "X-Forwarded-For": "203.0.113.9" },
      });
      await c.upload(gpxFile([{ name: "ruta-importada-secreta", segments: [line(61, 2, 1, 3600)] }]), {
        fileName: "archivo-secreto.gpx",
      });
      await c.t.drain();

      const lines = c.t.lines.join("\n");
      for (const secret of [
        "nombre-secreto-ruta",
        "notas-secretas",
        "etiqueta-secreta",
        "navegador-secreto",
        "203.0.113.9",
        "ruta-importada-secreta",
        "archivo-secreto",
        "clave-secreta-erronea",
        "ana@example.org",
      ]) {
        expect(lines).not.toContain(secret);
      }
      expect(lines).toContain("No se pudo guardar la ruta");
      expect(lines).toContain("No se pudo importar el archivo");
    } finally {
      await sql`DROP TRIGGER fallo_registro`.execute(c.t.db);
    }
  });
});

describe("Registros técnicos de la cuenta", () => {
  it("Registros técnicos: los fallos de administración, recuperación y avatar no llevan datos", async () => {
    await request(c.t.server)
      .put("/api/v1/cuenta/avatar")
      .set("Cookie", c.cookies.ana)
      .set("Content-Type", "image/jpeg")
      .send(jpeg())
      .expect(200);
    const before = await c.t.snapshot();
    await clearRegistry();
    await sql`CREATE TRIGGER fallo_registro BEFORE INSERT ON registro FOR EACH ROW
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'correo-secreto@example.org'`.execute(c.t.db);
    try {
      const admin = (req: request.Test) => req.set("Cookie", c.cookies.admin);
      const url = `/api/v1/cuentas/${c.ids.ana}`;
      await admin(request(c.t.server).patch(url))
        .send({ correo: "correo-secreto@example.org" })
        .expect(500);
      await admin(request(c.t.server).post(`${url}/clave-temporal`)).expect(500);
      await request(c.t.server)
        .delete("/api/v1/cuenta/avatar")
        .set("Cookie", c.cookies.ana)
        .expect(500);
      await expect(recoverAdmin(c.t.db, ADMIN_EMAIL, c.t.now())).rejects.toThrow(
        /^No se pudo recuperar el administrador \(ER_\w+\)$/,
      );

      const lines = c.t.lines.join("\n");
      expect(lines).toContain("No se pudo cambiar la cuenta");
      expect(lines).toContain("No se pudo asignar la contraseña temporal");
      expect(lines).toContain("No se pudo quitar el avatar");
      expect(lines).not.toContain("correo-secreto");
      expect(await c.t.snapshot()).toEqual(before);
    } finally {
      await sql`DROP TRIGGER fallo_registro`.execute(c.t.db);
    }
  });
});

describe("Operaciones publicadas", () => {
  it("Cada operación que modifica datos está anotada o exenta de forma explícita", () => {
    const routes = (c.t.app.locals.routes as { method: string; path: string }[])
      .filter((route) => route.method !== "get")
      .map((route) => `${route.method} ${route.path}`);
    const annotated = [
      "post /sesion",
      "delete /sesion",
      "put /cuenta/clave",
      "patch /cuenta",
      "put /cuenta/avatar",
      "delete /cuenta/avatar",
      "post /importaciones",
      "patch /rutas/:id",
      "post /rutas/papelera",
      "post /papelera/restaurar",
      "delete /papelera/:id",
      "delete /papelera",
      "post /rutas/etiquetas",
      "patch /etiquetas/:id",
      "delete /etiquetas/:id",
      "post /accesorios",
      "patch /accesorios/:id",
      "delete /accesorios/:id",
      "put /accesorios/:id/retirada",
      "delete /accesorios/:id/retirada",
      "put /accesorios/:id/foto",
      "delete /accesorios/:id/foto",
      "post /accesorios/:id/rutas-anteriores",
      "patch /tipos-accesorio/:id",
      "delete /tipos-accesorio/:id",
      "post /rutas/accesorios",
      "patch /cuentas/:id",
      "post /cuentas/:id/clave-temporal",
      "delete /registro",
    ];
    const exempt = [
      "post /cuentas", // el alta no tiene entrada propia en la cuenta nueva
      "post /cuentas/:id/eliminar", // borra la cuenta y su registro en cascada
    ];
    expect(new Set([...annotated, ...exempt]).size).toBe(annotated.length + exempt.length);
    expect(routes.sort()).toEqual([...annotated, ...exempt].sort());
  });
});
