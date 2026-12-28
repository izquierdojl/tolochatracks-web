import { afterEach, describe, expect, it, vi } from "vitest";
import { api, ApiError } from "../../src/api/client.ts";

const answer = (status: number, body: string) =>
  vi.fn<typeof fetch>().mockResolvedValue(new Response(body, { status }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Cliente HTTP", () => {
  it("envía un archivo tal cual y con el plazo que se le indica", async () => {
    const fetching = answer(200, "{}");
    vi.stubGlobal("fetch", fetching);
    const timeout = vi.spyOn(AbortSignal, "timeout");
    const file = new Blob(["<gpx/>"]);

    await api("/importaciones", { method: "POST", body: file, timeoutMs: 300_000 });

    const [url, options] = fetching.mock.calls[0]!;
    expect(url).toBe("/api/v1/importaciones");
    expect(options!.body).toBe(file);
    expect(options!.headers).toEqual({ "Content-Type": "application/octet-stream" });
    expect(timeout).toHaveBeenLastCalledWith(300_000);
  });

  it("admite cabeceras propias y conserva el tipo del cuerpo", async () => {
    const fetching = answer(200, "{}");
    vi.stubGlobal("fetch", fetching);
    const file = new Blob(["<gpx/>"]);

    await api("/importaciones", {
      method: "POST",
      body: file,
      headers: { "X-Nombre-Archivo": encodeURIComponent("Peñarroya.gpx") },
    });

    const [, options] = fetching.mock.calls[0]!;
    expect(options!.headers).toEqual({
      "Content-Type": "application/octet-stream",
      "X-Nombre-Archivo": encodeURIComponent("Peñarroya.gpx"),
    });
  });

  it("los demás cuerpos van como JSON, con 30 segundos de plazo", async () => {
    const fetching = answer(200, "{}");
    vi.stubGlobal("fetch", fetching);
    const timeout = vi.spyOn(AbortSignal, "timeout");

    await api("/cuenta", { method: "PATCH", body: { nombre: "Ana" } });

    expect(fetching.mock.calls[0]![1]!.body).toBe('{"nombre":"Ana"}');
    expect(timeout).toHaveBeenLastCalledWith(30_000);
  });

  it("Límite del proxy: un 413 sin el formato de la API tiene su propio mensaje", async () => {
    vi.stubGlobal("fetch", answer(413, "<html>413 Request Entity Too Large</html>"));

    const error = await api("/importaciones", { method: "POST" }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 413, code: "PROXY_TOO_LARGE" });
    expect((error as ApiError).message).toContain("no admite archivos tan grandes");
  });

  it("un 413 de la API conserva su mensaje", async () => {
    const body = { error: { code: "PAYLOAD_TOO_LARGE", message: "Demasiado grande" } };
    vi.stubGlobal("fetch", answer(413, JSON.stringify(body)));

    await expect(api("/importaciones")).rejects.toMatchObject({ code: "PAYLOAD_TOO_LARGE" });
  });
});
