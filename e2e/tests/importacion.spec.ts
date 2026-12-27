import type { Page } from "@playwright/test";
import { gpx, gpxFile, jsonFile, line } from "../../apps/api/test/fixtures/tracks.ts";
import { createPerson, signIn } from "./accounts.ts";
import { expect, test } from "./fixtures.ts";

const json = (name = "ruta.json", buffer = jsonFile()) => ({
  name,
  mimeType: "application/json",
  buffer,
});
const gpxUpload = (name: string, buffer: Buffer = gpxFile()) => ({
  name,
  mimeType: "application/gpx+xml",
  buffer,
});
/** Una ruta distinta por cada hora. */
const other = (hour: number) =>
  gpxUpload(
    `hora-${hour}.gpx`,
    gpxFile([{ type: "hiking", segments: [line(61, 2, 1, hour * 3600)] }]),
  );

const input = (page: Page) => page.getByLabel("Archivos JSON o GPX");
const files = (page: Page) => page.getByRole("list", { name: "Archivos" });
const file = (page: Page, name: string) =>
  files(page)
    .locator(":scope > li")
    .filter({ has: page.getByRole("heading", { name, exact: true }) });
const status = (page: Page) => page.locator("main p[role=status]");
const hasHorizontalScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
const UPLOADS = "**/api/v1/importaciones*";

/** Cuenta nueva, con la sesión iniciada y la página abierta. */
async function open(page: Page, baseURL: string) {
  await signIn(page, await createPerson(baseURL));
  await page.getByRole("link", { name: "Importar", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Importar" })).toBeVisible();
}

/** Cuenta las peticiones de importación que salen del navegador. */
function uploads(page: Page) {
  const sent: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/v1/importaciones")) sent.push(request.url());
  });
  return sent;
}

/** Retiene las subidas hasta que se llame a la función devuelta. */
async function hold(page: Page) {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.route(UPLOADS, async (route) => {
    await gate;
    await route.continue();
  });
  return release;
}

test.describe("Página de importación", () => {
  test("Subir varios archivos: uno a uno, con el avance y cada resultado", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!);
    const gates: (() => void)[] = [];
    await page.route(UPLOADS, async (route) => {
      await new Promise<void>((resolve) => gates.push(resolve));
      await route.continue();
    });
    const sent = uploads(page);

    await input(page).setInputFiles([other(1), other(2), other(3)]);

    await expect(status(page)).toHaveText("Subiendo: 0 de 3 archivos");
    await expect.poll(() => gates.length).toBe(1);
    expect(sent).toHaveLength(1);
    await expect(file(page, "hora-2.gpx")).toContainText("Pendiente");
    gates[0]!();
    await expect(file(page, "hora-1.gpx")).toContainText("Importada");
    await expect(status(page)).toHaveText("Subiendo: 1 de 3 archivos");
    await expect.poll(() => gates.length).toBe(2);
    gates[1]!();
    await expect.poll(() => gates.length).toBe(3);
    gates[2]!();
    await expect(file(page, "hora-3.gpx")).toContainText("Importada");
    expect(sent).toHaveLength(3);
  });

  test("Demasiados archivos: no se sube ninguno y se indica el máximo", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!);
    const sent = uploads(page);

    await input(page).setInputFiles(
      Array.from({ length: 101 }, (_, i) => json(`${i}.json`, Buffer.from("{}"))),
    );

    await expect(page.getByRole("alert")).toContainText("el máximo es de 100");
    await expect(files(page).locator("li")).toHaveCount(0);
    expect(sent).toHaveLength(0);
  });

  test("Archivo demasiado grande: se rechaza sin subirlo y los demás continúan", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!);
    const sent = uploads(page);

    await input(page).setInputFiles([
      gpxUpload("enorme.gpx", Buffer.alloc(25 * 1024 * 1024 + 1, " ")),
      json(),
    ]);

    await expect(file(page, "enorme.gpx")).toContainText("Rechazado: Supera el máximo de 25 MB");
    await expect(file(page, "ruta.json")).toContainText("Importada");
    expect(sent).toHaveLength(1);
  });

  test("Sin archivos todavía: explica qué se admite y los límites", async ({ page, baseURL }) => {
    await open(page, baseURL!);

    await expect(page.getByRole("main")).toContainText(
      "Admite los JSON que exporta TolochaTracks y archivos GPX de cualquier programa: hasta 100 archivos cada vez, de 25 MB como máximo cada uno.",
    );
    await expect(files(page).locator("li")).toHaveCount(0);
  });

  test("Enlace en la navegación: «Importar» solo con la sesión iniciada", async ({
    page,
    baseURL,
  }) => {
    const link = page
      .getByRole("navigation", { name: "Principal" })
      .getByRole("link", { name: "Importar" });
    await page.goto("/");
    await expect(page.getByRole("banner").getByRole("link", { name: "Entrar" })).toBeVisible();
    await expect(link).toHaveCount(0);

    await signIn(page, await createPerson(baseURL!));

    await expect(link).toBeVisible();
  });
});

test.describe("Resultado de la importación", () => {
  test("Ruta importada: fecha en la zona de la cuenta, actividad, distancia y tiempo", async ({
    newContext,
    baseURL,
  }) => {
    // El navegador está en otra zona: manda la de la cuenta, Europe/Madrid.
    const context = await newContext({ timezoneId: "America/Mexico_City" });
    const page = await context.newPage();
    await open(page, baseURL!);

    await input(page).setInputFiles(json("ruta.json", jsonFile(line(1801))));

    const item = file(page, "ruta.json");
    await expect(item).toContainText("Importada");
    for (const text of [
      "Fecha:1 may 2026 · 10:00",
      "Actividad:Correr",
      "Distancia:3,60 km",
      "Tiempo activo:30:00",
    ]) {
      await expect(item.locator("dl > div").filter({ hasText: text.split(":")[0] })).toHaveText(
        text,
      );
    }
  });

  test("Ruta rechazada: el motivo en español junto al nombre del archivo", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!);

    await input(page).setInputFiles([
      json("sin-fin.json", jsonFile(line(), { fin: undefined })),
      gpxUpload("notas.txt", Buffer.from("hola")),
    ]);

    await expect(file(page, "sin-fin.json")).toContainText("Rechazada");
    await expect(file(page, "sin-fin.json")).toContainText("La ruta no está terminada");
    await expect(file(page, "notas.txt")).toContainText(
      "Rechazado: El archivo no es un JSON de TolochaTracks ni un GPX",
    );
  });

  test("Reemplazo automático: el JSON que sustituye a un GPX lo indica", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!);
    await input(page).setInputFiles(gpxUpload("ruta.gpx"));
    await expect(file(page, "ruta.gpx")).toContainText("Importada");

    await input(page).setInputFiles(json());

    await expect(file(page, "ruta.json")).toContainText("Reemplazada");
    await expect(file(page, "ruta.json")).toContainText(
      "Ha reemplazado a la ruta que se importó desde GPX",
    );
  });

  test("Resumen final: cuántas se importan, reemplazan, omiten y rechazan", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!);
    await input(page).setInputFiles(gpxUpload("previa.gpx"));
    await expect(status(page)).toContainText("Terminado");

    await input(page).setInputFiles([
      other(1),
      other(2),
      other(1),
      json(),
      json("mala.json", jsonFile(line(1))),
    ]);

    await expect(status(page)).toHaveText(
      "Terminado: 2 rutas importadas, 1 reemplazada, 1 omitida por repetida, 1 rechazada",
    );
  });
});

test.describe("Reemplazar desde la web", () => {
  test("Reemplazar una repetida: pasa a reemplazada con las cifras nuevas", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!);
    await input(page).setInputFiles(json());
    await expect(file(page, "ruta.json")).toContainText("Importada");
    await input(page).setInputFiles([json("nueva.json", jsonFile(line(121, 4))), other(1)]);
    const item = file(page, "nueva.json");
    await expect(item).toContainText("Repetida, omitida");
    await expect(file(page, "hora-1.gpx")).toContainText("Importada");
    const untouched = await file(page, "hora-1.gpx").innerText();

    await item.getByRole("button", { name: "Reemplazar" }).click();

    await expect(item).toContainText("Reemplazada");
    await expect(item).toContainText("02:00");
    await expect(item.getByRole("button")).toHaveCount(0);
    expect(await file(page, "hora-1.gpx").innerText()).toBe(untouched);
    await expect(status(page)).toContainText("1 ruta importada, 1 reemplazada, 0 omitidas");
  });

  test("No reemplazable: un GPX de una ruta importada desde JSON", async ({ page, baseURL }) => {
    await open(page, baseURL!);
    await input(page).setInputFiles(json());
    await expect(file(page, "ruta.json")).toContainText("Importada");

    await input(page).setInputFiles(gpxUpload("ruta.gpx"));

    const item = file(page, "ruta.gpx");
    await expect(item).toContainText("Ya está importada desde el JSON, que tiene más datos");
    await expect(item.getByRole("button")).toHaveCount(0);
  });
});

test.describe("Interrupciones de la subida", () => {
  test("Fallo de conexión: error con «Reintentar» y los siguientes continúan", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!);
    await page.route(UPLOADS, (route) => route.abort(), { times: 1 });

    await input(page).setInputFiles([other(1), other(2)]);

    const failed = file(page, "hora-1.gpx");
    await expect(failed).toContainText("No se puede conectar con el servicio");
    await expect(file(page, "hora-2.gpx")).toContainText("Importada");
    await failed.getByRole("button", { name: "Reintentar" }).click();
    await expect(failed).toContainText("Importada");
  });

  test("Reintento tras guardar: el resultado es repetida y no hay duplicados", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!);
    // El servidor recibe y guarda, pero la respuesta no llega.
    await page.route(
      UPLOADS,
      async (route) => {
        await route.fetch();
        await route.abort();
      },
      { times: 1 },
    );
    await input(page).setInputFiles(json());

    await file(page, "ruta.json").getByRole("button", { name: "Reintentar" }).click();

    await expect(file(page, "ruta.json")).toContainText("Repetida, omitida");
    await expect(status(page)).toContainText("0 rutas importadas");
  });

  test("Sesión caducada durante la subida: no envía más y pide entrar", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!);
    const sent = uploads(page);
    let count = 0;
    await page.route(UPLOADS, async (route) => {
      // Antes del segundo archivo, la sesión deja de existir.
      if (++count === 2) {
        await page.request.delete("/api/v1/sesion");
        await page.context().clearCookies();
      }
      await route.continue();
    });

    await input(page).setInputFiles([other(1), other(2), other(3)]);

    await expect(page.getByRole("heading", { level: 1, name: "Entrar" })).toBeVisible();
    await expect(page.getByText("Tu sesión ha caducado")).toBeVisible();
    expect(sent).toHaveLength(2);
  });

  test("Cerrar durante la subida: el navegador pide confirmación", async ({ page, baseURL }) => {
    await open(page, baseURL!);
    const release = await hold(page);
    // El navegador solo pregunta si la persona ha interactuado con la página.
    await page.getByRole("heading", { level: 1 }).click();
    await input(page).setInputFiles([other(1), other(2)]);
    await expect(status(page)).toContainText("Subiendo");

    const asked = page.waitForEvent("dialog");
    void page.close({ runBeforeUnload: true });
    const dialog = await asked;

    expect(dialog.type()).toBe("beforeunload");
    await dialog.dismiss();
    release();
    await expect(status(page)).toContainText("Terminado");
    // Sin pendientes ya no pregunta.
    const dialogs: string[] = [];
    page.on("dialog", (d) => dialogs.push(d.type()));
    await page.reload();
    expect(dialogs).toEqual([]);
  });

  test("Límite del proxy: indica que el servidor no admite archivos tan grandes", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!);
    await page.route(UPLOADS, (route) =>
      route.fulfill({
        status: 413,
        contentType: "text/html",
        body: "<h1>413 Request Entity Too Large</h1>",
      }),
    );

    await input(page).setInputFiles(json());

    await expect(file(page, "ruta.json")).toContainText(
      "El servidor no admite archivos tan grandes",
    );
  });
});

test.describe("Importación accesible", () => {
  const LONG = `${"recorrido_con_un_nombre_larguisimo_".repeat(4)}.gpx`;

  /** El elemento con el foco es el pedido y se ve su contorno. */
  async function focused(page: Page) {
    return page.evaluate(() => {
      const active = document.activeElement!;
      return {
        tag: active.tagName,
        type: active.getAttribute("type"),
        text: active.textContent ?? "",
        outline: getComputedStyle(active).outlineStyle,
      };
    });
  }

  async function tabTo(page: Page, match: (element: { tag: string; type: string | null; text: string }) => boolean) {
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press("Tab");
      const current = await focused(page);
      if (match(current)) {
        expect(current.outline).not.toBe("none");
        return;
      }
    }
    throw new Error("No se llega con el tabulador");
  }

  test("Importar con teclado: elegir, reintentar y reemplazar sin perder el foco", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!);
    await input(page).setInputFiles(json());
    await expect(status(page)).toContainText("Terminado");
    await page.route(UPLOADS, (route) => route.abort(), { times: 1 });

    // Antes de recorrer la página: Playwright tarda en interceptar el selector y, si
    // se pulsa Intro enseguida, el navegador abre el suyo y lo cancela.
    const chooser = page.waitForEvent("filechooser");
    await tabTo(page, (e) => e.type === "file");
    await page.keyboard.press("Enter");
    await (await chooser).setFiles([other(1), json()]);
    await expect(status(page)).toContainText("Terminado");

    await tabTo(page, (e) => e.tag === "BUTTON" && e.text === "Reintentar");
    await page.keyboard.press("Enter");
    await expect(file(page, "hora-1.gpx")).toContainText("Importada");
    expect(await focused(page)).toMatchObject({ tag: "LI", outline: "solid" });

    await tabTo(page, (e) => e.tag === "BUTTON" && e.text === "Reemplazar");
    await page.keyboard.press("Enter");
    await expect(file(page, "ruta.json")).toContainText("Reemplazada");
    expect(await focused(page)).toMatchObject({ tag: "LI", outline: "solid" });
  });

  test("Importar en el móvil: nombres largos sin desplazamiento horizontal", async ({
    page,
    baseURL,
  }, testInfo) => {
    await open(page, baseURL!);
    await page.setViewportSize({ width: 360, height: 740 });

    await input(page).setInputFiles([
      gpxUpload(
        LONG,
        Buffer.from(gpx([{ name: "Senda".repeat(30), type: "running", segments: [line()] }])),
      ),
      json(),
      json("repetida.json"),
      json("sin-fin.json", jsonFile(line(), { id: "x", fin: undefined })),
    ]);
    await expect(status(page)).toContainText("Terminado");

    expect(await hasHorizontalScroll(page)).toBe(false);
    // Capturas de los dos temas y anchos, para revisarlas.
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      for (const width of [360, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        expect(await hasHorizontalScroll(page)).toBe(false);
        await page.screenshot({
          path: testInfo.outputPath(`importar-${colorScheme}-${width}.png`),
          fullPage: true,
        });
      }
    }
  });
});
