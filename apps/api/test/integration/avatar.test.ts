import { sql } from "kysely";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { saveAvatar } from "../../src/accounts/avatar.ts";
import { AVATAR_MAX_BYTES } from "../../src/accounts/avatar-image.ts";
import { app0, dqt, jpeg, segment } from "../fixtures/jpeg.ts";
import { DAY, testContext, type TestContext } from "./context.ts";

let t: TestContext;
const EMAIL = "ana@example.org";
const ADMIN = "admin@example.org";
let id: number;

beforeEach(async () => {
  t = await testContext();
  id = await t.seed({ email: EMAIL, name: "Ana" });
  await t.seed({ email: ADMIN, name: "Berta", role: "administrador" });
});
afterEach(() => t.close());

/** Dos avatares distintos, reconocibles por sus datos comprimidos. */
const first = jpeg({ scan: Buffer.from("avatar-ficticio-primero") });
const second = jpeg({ scan: Buffer.from("avatar-ficticio-segundo") });

const URL = "/api/v1/cuenta/avatar";
const put = (cookie: string, data: Buffer) =>
  request(t.server)
    .put(URL)
    .set("Cookie", cookie)
    .set("Content-Type", "image/jpeg")
    .send(data);
const get = (cookie: string) =>
  request(t.server).get(URL).set("Cookie", cookie).buffer(true).parse(binary);
const remove = (cookie: string) => request(t.server).delete(URL).set("Cookie", cookie);
const stored = () => t.db.selectFrom("avatares").selectAll().orderBy("cuenta_id").execute();

function binary(res: request.Response, done: (error: Error | null, body: Buffer) => void) {
  const chunks: Buffer[] = [];
  res.on("data", (chunk: Buffer) => chunks.push(chunk));
  res.on("end", () => done(null, Buffer.concat(chunks)));
}

describe("Avatar propio", () => {
  it("Guardar y sustituir el avatar: solo se conserva el segundo, también en otro navegador", async () => {
    const cookie = await t.signIn(EMAIL);
    const saved = await put(cookie, first);
    expect(saved.status).toBe(200);
    expect(saved.body.cuenta.avatarEn).toBe(t.now().toISOString());

    t.advance(1000);
    const replaced = await put(cookie, second);

    expect(replaced.body.cuenta.avatarEn).toBe(t.now().toISOString());
    expect(await stored()).toHaveLength(1);
    const other = await t.login(EMAIL);
    expect(other.body.cuenta.avatarEn).toBe(t.now().toISOString());
    const again = await t.signIn(EMAIL);
    const image = await get(again);
    expect(image.status).toBe(200);
    expect(image.headers["content-type"]).toBe("image/jpeg");
    expect(image.headers["x-content-type-options"]).toBe("nosniff");
    expect(image.headers["cache-control"]).toBe("no-store");
    expect(image.body).toEqual(second);
    const session = await request(t.server).get("/api/v1/sesion").set("Cookie", again);
    expect(session.body.cuenta.avatarEn).toBe(t.now().toISOString());
  });

  it("dos envíos simultáneos dejan uno de los dos completo", async () => {
    const cookie = await t.signIn(EMAIL);

    const results = await Promise.all([put(cookie, first), put(cookie, second)]);

    expect(results.map((res) => res.status)).toEqual([200, 200]);
    const [row] = await stored();
    expect([first, second]).toContainEqual(row!.datos);
  });

  it("Quitar el avatar propio: sin avatar, y repetirlo también termina bien", async () => {
    const cookie = await t.signIn(EMAIL);
    await put(cookie, first);

    for (let i = 0; i < 2; i++) {
      const res = await remove(cookie);
      expect(res.status).toBe(200);
      expect(res.body.cuenta.avatarEn).toBeNull();
    }
    expect(await stored()).toEqual([]);
  });

  it("Consultar sin avatar: 404 NOT_FOUND", async () => {
    const res = await request(t.server).get(URL).set("Cookie", await t.signIn(EMAIL));

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });

  it("Desactivar y eliminar con avatar: se conserva al reactivar y se borra al eliminar", async () => {
    await put(await t.signIn(EMAIL), first);
    const admin = await t.signIn(ADMIN);
    const change = (activa: boolean) =>
      request(t.server).patch(`/api/v1/cuentas/${id}`).set("Cookie", admin).send({ activa });

    await change(false);
    expect(await stored()).toHaveLength(1);
    await change(true);
    expect((await get(await t.signIn(EMAIL))).body).toEqual(first);

    const deleted = await request(t.server)
      .post(`/api/v1/cuentas/${id}/eliminar`)
      .set("Cookie", admin)
      .send({ correo: EMAIL });
    expect(deleted.status).toBe(204);
    expect(await stored()).toEqual([]);
  });
});

describe("Imagen admitida como avatar", () => {
  it.each([
    ["un PNG", Buffer.from("89504e470d0a1a0a0000000d49484452", "hex")],
    ["otras medidas", jpeg({ frame: [segment(0xc0, [8, 0, 64, 0, 64, 1, 1, 17, 0])] })],
    ["uno cortado", first.subarray(0, -5)],
    ["un cuerpo vacío", Buffer.alloc(0)],
  ])(
    "Formato o medidas no admitidos (%s): 400 y se conserva el anterior",
    async (_name, data) => {
      const cookie = await t.signIn(EMAIL);
      await put(cookie, first);

      const res = await put(cookie, data);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("INVALID_AVATAR");
      expect(res.body.error.message).toMatch(/^El avatar /);
      expect((await get(cookie)).body).toEqual(first);
    },
  );

  it.each([
    ["EXIF", jpeg({ head: [app0(), segment(0xe1, Buffer.from("Exif")), dqt()] })],
    ["un comentario", jpeg({ head: [app0(), segment(0xfe, Buffer.from("hola")), dqt()] })],
    ["datos tras el final", Buffer.concat([first, Buffer.from("de más")])],
  ])("Avatar con datos ocultos (%s): 400 y no se guarda nada", async (_name, data) => {
    const res = await put(await t.signIn(EMAIL), data);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_AVATAR");
    expect(await stored()).toEqual([]);
  });

  it("Avatar demasiado grande: 413 PAYLOAD_TOO_LARGE y no se guarda", async () => {
    const cookie = await t.signIn(EMAIL);
    const sized = (bytes: number) =>
      jpeg({ scan: Buffer.alloc(bytes - jpeg({ scan: [] }).length, 1) });

    const res = await put(cookie, sized(AVATAR_MAX_BYTES + 1));

    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe("PAYLOAD_TOO_LARGE");
    expect(await stored()).toEqual([]);
    expect((await put(cookie, sized(AVATAR_MAX_BYTES))).status).toBe(200);
  });

  it("publica las tres operaciones en el documento OpenAPI", async () => {
    const { body } = await request(t.server).get("/api/v1/openapi.json");

    const operations = body.paths["/api/v1/cuenta/avatar"];
    expect(Object.keys(operations).sort()).toEqual(["delete", "get", "put"]);
    expect(Object.keys(operations.get.responses["200"].content)).toEqual(["image/jpeg"]);
  });
});

describe("Privacidad del avatar y de la vista", () => {
  it("Avatar de otra cuenta: cada una solo recibe y modifica el suyo", async () => {
    const ana = await t.signIn(EMAIL);
    const admin = await t.signIn(ADMIN);
    await put(ana, first);
    await put(admin, second);

    expect((await get(ana)).body).toEqual(first);
    expect((await get(admin)).body).toEqual(second);
    // No hay forma de indicar otra cuenta: lo que se añada a la dirección no cuenta.
    const asked = await request(t.server)
      .get(`${URL}?cuenta=${id}&id=${id}`)
      .set("Cookie", admin)
      .buffer(true)
      .parse(binary);
    expect(asked.body).toEqual(second);
    for (const path of [`${URL}/${id}`, `/api/v1/cuentas/${id}/avatar`]) {
      expect((await request(t.server).get(path).set("Cookie", admin)).status).toBe(404);
    }

    await remove(admin);
    expect((await get(ana)).body).toEqual(first);
    await put(admin, second);
    await remove(ana);
    expect((await get(admin)).body).toEqual(second);
  });

  it("Gestión sin avatar ni vista: con un avatar guardado, las respuestas no lo indican", async () => {
    const ana = await t.signIn(EMAIL);
    await put(ana, first);
    const admin = await t.signIn(ADMIN);
    const keys = ["activa", "cambioPendiente", "correo", "creadaEn", "id", "nombre", "rol", "ultimoAccesoEn", "zonaHoraria"];

    const listed = await request(t.server).get("/api/v1/cuentas").set("Cookie", admin);
    const changed = await request(t.server)
      .patch(`/api/v1/cuentas/${id}`)
      .set("Cookie", admin)
      .send({ rol: "persona" });

    for (const account of [...listed.body.cuentas, changed.body.cuenta]) {
      expect(Object.keys(account).sort()).toEqual(keys);
    }
  });

  it("Avatar sin acceso: 401 sin sesión y 403 con la contraseña temporal", async () => {
    const temporaryId = await t.seed({
      email: "nueva@example.org",
      temporary: true,
      expiresAt: new Date(t.now().getTime() + 7 * DAY),
    });
    await saveAvatar(t.db, temporaryId, second, t.now(), { origen: "web" });
    const before = await stored();
    const temporary = await t.signIn("nueva@example.org");

    for (const [cookie, status, code] of [
      ["", 401, "UNAUTHENTICATED"],
      [temporary, 403, "PASSWORD_CHANGE_REQUIRED"],
    ] as const) {
      for (const res of [
        await request(t.server).get(URL).set("Cookie", cookie),
        await put(cookie, first),
        await remove(cookie),
      ]) {
        expect(res.status).toBe(status);
        expect(res.body.error.code).toBe(code);
      }
    }
    expect(await stored()).toEqual(before);
  });

  it("Registros sin el avatar: si falla la base de datos, 500 y sin la imagen", async () => {
    const cookie = await t.signIn(EMAIL);
    await sql`RENAME TABLE avatares TO avatares_fuera`.execute(t.db);

    const res = await put(cookie, first);

    expect(res.status).toBe(500);
    const written = t.lines.join("\n");
    expect(written).toContain("No se pudo guardar el avatar");
    for (const form of ["avatar-ficticio", "JFIF"]) {
      expect(written).not.toContain(form);
      expect(written.toLowerCase()).not.toContain(Buffer.from(form).toString("hex"));
    }
    expect(written).not.toContain([...first.subarray(0, 4)].join(","));
    await sql`RENAME TABLE avatares_fuera TO avatares`.execute(t.db);
  });

  it("responde 401 si la cuenta se elimina durante el envío, sin guardar nada", async () => {
    await t.db.deleteFrom("cuentas").where("id", "=", id).execute();

    await expect(saveAvatar(t.db, id, first, t.now(), { origen: "web" })).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHENTICATED",
    });
    expect(await stored()).toEqual([]);
  });
});
