import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createFirstAdmin } from "../../src/accounts/first-admin.ts";
import { createLogger } from "../../src/logger.ts";
import { cookieOf, testContext, type TestContext } from "./context.ts";
import { testAdmin } from "./helpers.ts";

/** Todo lo escrito, con el mismo registro que usa la aplicación. */
const output: string[] = [];
const logger = createLogger({
  write: (line) => output.push(line),
  writeError: (line) => output.push(line),
});

let t: TestContext;

beforeEach(async () => {
  output.length = 0;
  t = await testContext({ logger });
});
afterEach(() => t.close());

describe("Privacidad de los registros", () => {
  it("Registros de una visita completa: sin correos, contraseñas ni identificadores", async () => {
    await createFirstAdmin(t.db, testAdmin, logger);
    const chosen = "carrascas-en-la-umbria";
    const wrong = "no-es-la-contraseña-9";
    const email = "carla@example.org";

    const first = cookieOf(await t.login(testAdmin.email, testAdmin.password));
    const changed = await request(t.server)
      .put("/api/v1/cuenta/clave")
      .set("Cookie", first)
      .send({ actual: testAdmin.password, nueva: chosen });
    const admin = cookieOf(changed);
    const create = () =>
      request(t.server)
        .post("/api/v1/cuentas")
        .set("Cookie", admin)
        .send({ correo: email, nombre: "Carla" });
    const temporary = (await create()).body.claveTemporal as string;
    await t.login(email, wrong);
    const carla = cookieOf(await t.login(email, temporary));
    expect((await create()).body.error.code).toBe("EMAIL_IN_USE");
    expect(
      (
        await request(t.server)
          .patch(`/api/v1/cuentas/${(await t.account(email))!.id}`)
          .set("Cookie", admin)
          .send({ correo: testAdmin.email })
      ).status,
    ).toBe(409);
    await request(t.server)
      .post("/api/v1/cuenta/clave")
      .set("Content-Type", "application/json")
      .send(`{"clave": "${wrong}`);

    const written = [...output, ...t.lines].join("\n");
    expect(written).toContain("primer administrador");
    const identifiers = [first, admin, carla].map((cookie) => cookie.split("=")[1]!);
    for (const secret of [testAdmin.email, email, testAdmin.password, chosen, wrong, temporary]) {
      expect(written).not.toContain(secret);
    }
    for (const id of identifiers) expect(written).not.toContain(id);
  });
});
