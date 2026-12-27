// El `test` de todos los archivos: ninguna petición a otro dominio llega a salir.
// Se responden con una imagen propia, y si alguna escapa a la interceptación, el
// test falla. Además, el navegador no resuelve otros nombres (playwright.config).
import {
  test as base,
  type BrowserContext,
  type BrowserContextOptions,
  expect,
  type Request,
} from "@playwright/test";

/** Un punto de color que hace de tesela. */
const TILE = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGN4/vEjAAWuAtHm1fQ2AAAAAElFTkSuQmCC",
  "base64",
);

export interface External {
  /** Las interceptadas, en orden. */
  requests: Request[];
  /** Como si el proveedor no respondiera. */
  fail: boolean;
  /** Las que han salido sin pasar por aquí. */
  escaped: () => string[];
}

interface Guard extends External {
  watch: (context: BrowserContext, origin: string) => Promise<void>;
}

export const test = base.extend<{
  external: Guard;
  newContext: (options?: BrowserContextOptions) => Promise<BrowserContext>;
}>({
  // Playwright exige desestructurar el primer argumento, aunque no se use nada.
  // eslint-disable-next-line no-empty-pattern
  external: async ({}, use) => {
    const seen: Request[] = [];
    const handled = new WeakSet<Request>();
    const guard: Guard = {
      requests: [],
      fail: false,
      escaped: () => seen.filter((request) => !handled.has(request)).map((request) => request.url()),
      async watch(context, origin) {
        const foreign = (url: URL) => url.protocol.startsWith("http") && url.origin !== origin;
        context.on("request", (request) => {
          if (foreign(new URL(request.url()))) seen.push(request);
        });
        await context.route(foreign, async (route) => {
          handled.add(route.request());
          guard.requests.push(route.request());
          if (guard.fail) await route.abort();
          else await route.fulfill({ contentType: "image/png", body: TILE });
        });
      },
    };
    await use(guard);
    expect(guard.escaped(), "Peticiones a otros dominios sin interceptar").toEqual([]);
  },
  context: async ({ context, baseURL, external }, use) => {
    await external.watch(context, baseURL!);
    await use(context);
  },
  /** Otro navegador, con las mismas garantías. */
  newContext: async ({ browser, baseURL, external }, use) => {
    const opened: BrowserContext[] = [];
    await use(async (options) => {
      const context = await browser.newContext({ baseURL: baseURL!, locale: "es-ES", ...options });
      await external.watch(context, baseURL!);
      opened.push(context);
      return context;
    });
    for (const context of opened) await context.close();
  },
});

export { expect };
