import { sql } from "kysely";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { retryDeadlock } from "../../src/db/deadlock.ts";
import { DAY, PASSWORD, testContext, type TestContext } from "./context.ts";

let ctx: TestContext;
beforeEach(async () => {
  ctx = await testContext();
});
afterEach(() => ctx.close());

const NEXT = "otra-senda-entre-carrascas";

describe("Accesos simultáneos", () => {
  it("entrar no espera a las sesiones vigentes de otras personas", async () => {
    await ctx.seed({ email: "ana@example.org" });
    await ctx.seed({ email: "blas@example.org" });
    await ctx.signIn("ana@example.org");
    const { id_hash } = await ctx.db
      .selectFrom("sesiones")
      .select("id_hash")
      .executeTakeFirstOrThrow();

    await ctx.db.transaction().execute(async (trx) => {
      // Otra operación tiene bloqueada la sesión de Ana.
      await trx
        .updateTable("sesiones")
        .set({ mantener: true })
        .where("id_hash", "=", id_hash)
        .execute();
      const entered = await Promise.race([
        ctx.login("blas@example.org").then((res) => res.status),
        new Promise((done) => setTimeout(() => done("sigue esperando"), 3000)),
      ]);
      expect(entered).toBe(200);
    });
  });

  it("muchas personas entran y cambian su contraseña a la vez sin errores", async () => {
    const emails = Array.from({ length: 16 }, (_, i) => `persona-${i}@example.org`);
    await Promise.all(emails.map((email) => ctx.seed({ email })));
    const changing = emails.slice(0, 6);
    const cookies = await Promise.all(changing.map((email) => ctx.signIn(email)));

    const statuses: number[] = [];
    for (let round = 0; round < 6; round++) {
      const logins = emails.slice(6).map((email) => ctx.login(email).then((res) => res.status));
      const change = request(ctx.server)
        .put("/api/v1/cuenta/clave")
        .set("Cookie", cookies[round]!)
        .send({ actual: PASSWORD, nueva: NEXT })
        .then((res) => res.status);
      statuses.push(...(await Promise.all([...logins, change])));
    }

    expect(statuses.filter((status) => status >= 400)).toEqual([]);
  }, 30_000);

  it("un fallo al borrar las sesiones caducadas no impide entrar", async () => {
    await ctx.seed({ email: "ana@example.org" });
    await ctx.signIn("ana@example.org");
    ctx.advance(91 * DAY);
    await sql`
      CREATE TRIGGER sin_borrar BEFORE DELETE ON sesiones FOR EACH ROW
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'fallo de prueba'
    `.execute(ctx.db);

    expect((await ctx.login("ana@example.org")).status).toBe(200);
  });

  it("dos operaciones interbloqueadas terminan las dos", async () => {
    const ids = [
      await ctx.seed({ email: "ana@example.org" }),
      await ctx.seed({ email: "blas@example.org" }),
    ];
    let attempts = 0;
    let locked = 0;
    let open!: () => void;
    const both = new Promise<void>((resolve) => (open = resolve));
    /** Bloquea una cuenta y, cuando la otra operación tiene la suya, pide la contraria. */
    const cross = (order: number[]) =>
      retryDeadlock(() => {
        attempts += 1;
        return ctx.db.transaction().execute(async (trx) => {
          for (const id of order) {
            await trx.updateTable("cuentas").set({ nombre: "X" }).where("id", "=", id).execute();
            if (++locked === 2) open();
            await both;
          }
        });
      });

    await Promise.all([cross(ids), cross([...ids].reverse())]);

    expect(attempts).toBeGreaterThan(2);
  });
});
