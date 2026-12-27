import { describe, expect, it } from "vitest";
import { ApiError } from "../../src/api/client.ts";
import {
  ImportQueue,
  isBusy,
  MAX_FILE_BYTES,
  progressText,
  type RouteResult,
  type Upload,
} from "../../src/import/queue.ts";

const file = (name: string, size = 10) => ({ name, size }) as File;
const result = (values: Partial<RouteResult> = {}): RouteResult => ({
  indice: 0,
  nombre: null,
  estado: "importada",
  ruta: {
    id: 7,
    inicio: "2026-05-01T08:00:00.000Z",
    actividad: "correr",
    distanciaMetros: 100,
    tiempoActivoSegundos: 60,
  },
  reemplazable: false,
  motivo: null,
  avisos: [],
  ...values,
});

/** Subidas que el test resuelve a mano. */
function server() {
  const calls: {
    name: string;
    replace: number | undefined;
    restore: number | undefined;
    ok: (...results: RouteResult[]) => void;
    fail: (error: unknown) => void;
  }[] = [];
  const upload: Upload = (sent, target) =>
    new Promise((resolve, reject) => {
      calls.push({
        name: sent.name,
        replace: target?.action === "replace" ? target.route : undefined,
        restore: target?.action === "restore" ? target.route : undefined,
        ok: (...resultados) => resolve({ resultados }),
        fail: reject,
      });
    });
  return { calls, queue: new ImportQueue(upload) };
}

const settle = () => new Promise((resolve) => setTimeout(resolve));
const states = (queue: ImportQueue) => queue.snapshot().map((item) => item.status);
const repeatedResult = result({ estado: "repetida", reemplazable: true });

describe("Cola de subida", () => {
  it("sube de uno en uno, en orden, y muestra cuántos van", async () => {
    const { queue, calls } = server();

    queue.add([file("a"), file("b"), file("c")]);

    expect(calls.map((c) => c.name)).toEqual(["a"]);
    expect(states(queue)).toEqual(["uploading", "pending", "pending"]);
    expect(progressText(queue.snapshot())).toBe("Subiendo: 0 de 3 archivos");
    calls[0]!.ok(result());
    await settle();
    expect(calls.map((c) => c.name)).toEqual(["a", "b"]);
    expect(progressText(queue.snapshot())).toBe("Subiendo: 1 de 3 archivos");
    calls[1]!.ok(result({ estado: "repetida" }), result({ indice: 1, estado: "rechazada" }));
    await settle();
    calls[2]!.ok(result({ estado: "reemplazada" }));
    await settle();
    expect(isBusy(queue.snapshot())).toBe(false);
    expect(progressText(queue.snapshot())).toBe(
      "Terminado: 1 ruta importada, 1 reemplazada, 1 omitida por repetida, 1 rechazada",
    );
  });

  it("no sube más de 100 archivos ni uno de más de 25 MB", async () => {
    const { queue, calls } = server();

    expect(queue.add(Array.from({ length: 101 }, (_, i) => file(`${i}`)))).toBe(false);
    expect(calls).toHaveLength(0);
    expect(queue.snapshot()).toEqual([]);

    expect(queue.add([file("grande", MAX_FILE_BYTES + 1), file("justo", MAX_FILE_BYTES)])).toBe(
      true,
    );
    expect(states(queue)).toEqual(["rejected", "uploading"]);
    expect(calls.map((c) => c.name)).toEqual(["justo"]);
  });

  it("tras un fallo sigue con los demás y permite reintentar ese", async () => {
    const { queue, calls } = server();
    queue.add([file("a"), file("b"), file("c")]);

    calls[0]!.fail(new ApiError(0, "NETWORK_ERROR", "Sin conexión"));
    await settle();
    calls[1]!.fail(new ApiError(422, "UNSUPPORTED_FILE", "No vale"));
    await settle();
    calls[2]!.ok(result());
    await settle();

    expect(states(queue)).toEqual(["error", "rejected", "done"]);
    expect(progressText(queue.snapshot())).toContain("1 rechazada, 1 archivo sin subir");
    queue.retry(queue.snapshot()[1]!.id);
    expect(calls).toHaveLength(3);
    queue.retry(queue.snapshot()[0]!.id);
    expect(calls.map((c) => c.name)).toEqual(["a", "b", "c", "a"]);
  });

  it("se detiene si la sesión deja de valer", async () => {
    const { queue, calls } = server();
    queue.add([file("a"), file("b")]);

    calls[0]!.fail(new ApiError(401, "UNAUTHENTICATED", "Entra"));
    await settle();

    expect(calls).toHaveLength(1);
  });

  it("al pararla termina lo que está en curso y no envía más", async () => {
    const { queue, calls } = server();
    queue.add([file("a"), file("b")]);

    queue.stop();
    calls[0]!.ok(result());
    await settle();

    expect(calls).toHaveLength(1);
    expect(states(queue)).toEqual(["done", "pending"]);
    queue.start();
    expect(calls).toHaveLength(2);
  });

  it("reemplaza una repetida con el mismo archivo y no cambia los demás resultados", async () => {
    const { queue, calls } = server();
    queue.add([file("a")]);
    const other = result({ indice: 1 });
    calls[0]!.ok(repeatedResult, other);
    await settle();
    const [item] = queue.snapshot();

    queue.replace(item!.id, 0);
    queue.replace(item!.id, 0);

    expect(calls).toHaveLength(2);
    expect(calls[1]).toMatchObject({ name: "a", replace: 7 });
    expect(isBusy(queue.snapshot())).toBe(true);
    calls[1]!.ok(result({ estado: "reemplazada" }));
    await settle();
    expect(queue.snapshot()[0]!.results).toMatchObject([
      { indice: 0, estado: "reemplazada", reemplazable: false, busy: undefined },
      other,
    ]);
  });

  it("si el reemplazo falla, lo indica y se puede volver a intentar", async () => {
    const { queue, calls } = server();
    queue.add([file("a")]);
    calls[0]!.ok(repeatedResult);
    await settle();
    const [item] = queue.snapshot();
    queue.replace(item!.id, 0);

    calls[1]!.fail(new ApiError(0, "NETWORK_ERROR", "Sin conexión"));
    await settle();

    expect(queue.snapshot()[0]!.results[0]).toMatchObject({
      estado: "repetida",
      reemplazable: true,
      error: "Sin conexión",
    });
    queue.replace(item!.id, 0);
    expect(calls).toHaveLength(3);
  });

  it("restaura una de la papelera con el mismo archivo y no cambia los demás", async () => {
    const { queue, calls } = server();
    queue.add([file("a")]);
    const other = result({ indice: 1 });
    calls[0]!.ok(result({ estado: "papelera" }), other);
    await settle();
    const [item] = queue.snapshot();
    expect(progressText(queue.snapshot())).toContain("1 en la papelera");

    queue.restore(item!.id, 0);
    queue.restore(item!.id, 0);
    // Una importada no se puede restaurar.
    queue.restore(item!.id, 1);

    expect(calls).toHaveLength(2);
    expect(calls[1]).toMatchObject({ name: "a", restore: 7 });
    expect(isBusy(queue.snapshot())).toBe(true);
    calls[1]!.ok(result({ estado: "restaurada" }));
    await settle();
    expect(queue.snapshot()[0]!.results).toMatchObject([
      { indice: 0, estado: "restaurada" },
      other,
    ]);
    expect(progressText(queue.snapshot())).toContain("1 restaurada");
    expect(progressText(queue.snapshot())).not.toContain("papelera");
  });

  it("si ya no está en la papelera, lo dice en ese resultado", async () => {
    const { queue, calls } = server();
    queue.add([file("a")]);
    calls[0]!.ok(result({ estado: "papelera" }));
    await settle();
    queue.restore(queue.snapshot()[0]!.id, 0);

    calls[1]!.fail(new ApiError(404, "NOT_FOUND", "La ruta no existe"));
    await settle();

    expect(queue.snapshot()[0]!.results[0]).toMatchObject({
      estado: "papelera",
      error: "La ruta ya no está en la papelera",
    });
  });
});
