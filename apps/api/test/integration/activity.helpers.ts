// Contexto con las operaciones de rutas y el registro limpio entre tests.
import { record } from "../../src/activity/record.ts";
import type { ActivityEvent } from "../../src/activity/events.ts";
import type { Database } from "../../src/db/database.ts";
import { organizeContext } from "./organize.helpers.ts";

export async function activityContext() {
  const base = await organizeContext();
  const { t } = base;

  async function reset() {
    // Aplicación nueva: olvida los intentos fallidos del test anterior.
    await t.restart();
    await t.db.deleteFrom("registro").execute();
    await t.db.deleteFrom("archivos").execute();
    await t.db.deleteFrom("etiquetas").execute();
    await t.db.deleteFrom("avatares").execute();
    // El reloj pudo avanzar en otro test: se vuelve a entrar y se limpia su entrada.
    base.cookies.ana = await t.signIn("ana@example.org");
    base.cookies.berta = await t.signIn("berta@example.org");
    base.cookies.admin = await t.signIn("admin@example.org");
    await t.drain();
    await t.db.deleteFrom("registro").execute();
    t.lines.length = 0;
  }

  await reset();

  return {
    ...base,
    reset,
    /** Inserta una entrada como lo haría un servicio, para preparar datos. */
    add(accountId: number, now: Date, event: ActivityEvent) {
      return t.db.transaction().execute((trx) => record(trx, accountId, now, event));
    },
    entries(accountId = base.ids.ana) {
      return t.db
        .selectFrom("registro")
        .selectAll()
        .where("cuenta_id", "=", accountId)
        .orderBy("id")
        .execute();
    },
    routesOf(entryId: number) {
      return t.db
        .selectFrom("registro_rutas")
        .selectAll()
        .where("entrada_id", "=", entryId)
        .orderBy("posicion")
        .execute();
    },
    /** Registro por la API, ya con la escritura en segundo plano terminada. */
    async list(query: Record<string, string | number> = {}, cookie = base.cookies.ana) {
      await t.drain();
      return base.call("get", `/registro${Object.keys(query).length ? `?${new URLSearchParams(query as Record<string, string>)}` : ""}`, cookie);
    },
    async apiEntryRoutes(entryId: number, query: Record<string, string | number> = {}, cookie = base.cookies.ana) {
      await t.drain();
      const qs = new URLSearchParams(query as Record<string, string>).toString();
      return base.call("get", `/registro/${entryId}/rutas${qs ? `?${qs}` : ""}`, cookie);
    },
  };
}

export type ActivityContext = Awaited<ReturnType<typeof activityContext>>;

export async function addEntry(
  db: Database,
  accountId: number,
  now: Date,
  event: ActivityEvent,
) {
  return db.transaction().execute((trx) => record(trx, accountId, now, event));
}
