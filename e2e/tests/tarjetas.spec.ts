import type { Page } from "@playwright/test";
import { jsonFile, line } from "../../apps/api/test/fixtures/tracks.ts";
import { expect, test } from "./fixtures.ts";
import { edit, tabOnto } from "./organizar.ts";
import {
  at,
  hasHorizontalScroll,
  newPerson,
  track,
  upload,
  uploadTracks,
} from "./rutas.ts";

const main = (page: Page) => page.getByRole("main");
const cards = (page: Page) => main(page).locator("a[href^='/rutas/']");
const totals = (page: Page, name = "Totales") => page.locator(`dl[aria-label="${name}"]`);
const views = (page: Page) => main(page).getByRole("navigation", { name: "Vista" });
const tab = (page: Page, name: string) => views(page).getByRole("link", { name });
const current = (page: Page) => views(page).locator("[aria-current=page]");
const button = (page: Page, name: string) => main(page).getByRole("button", { name, exact: true });
const boxes = (page: Page) => main(page).getByRole("checkbox");
/** La cuadrícula de cada mes. */
const grid = (page: Page) => main(page).locator("section ul").first();
const columns = (page: Page) =>
  grid(page).evaluate((list) => getComputedStyle(list).gridTemplateColumns.split(" ").length);
const LIST = /\/api\/v1\/rutas(\?.*)?$/;

/** Una carrera el 2 de mayo y una caminata con nombre el 20 de abril. */
const two = () => [
  track(at("2026-05-02T08:00:00Z")),
  track(at("2026-04-20T08:00:00Z"), "hiking", "Senda de la umbría", 901),
];
const many = (count: number) => Array.from({ length: count }, (_, i) => track(i * 3600));

async function open(page: Page, baseURL: string, tracks = two(), path = "/rutas?vista=tarjetas") {
  await newPerson(page, baseURL);
  const ids = tracks.length ? await uploadTracks(page, tracks) : [];
  await page.goto(path);
  return ids;
}

async function prefer(page: Page, vistaRutas: string) {
  const response = await page.request.patch("/api/v1/cuenta", { data: { vistaRutas } });
  expect(response.status()).toBe(200);
}

test.describe("Vista de tarjetas", () => {
  test("Ver las tarjetas: totales y rutas por meses con sus datos, cada una con su detalle", async ({
    page,
    baseURL,
  }) => {
    const [run] = await open(page, baseURL!, two(), "/rutas");
    await edit(page, run!, { etiquetas: ["Monte"] });
    await page.reload();

    await tab(page, "Tarjetas").click();

    await expect(current(page)).toHaveText("Tarjetas");
    await expect(totals(page)).toContainText("Rutas2");
    await expect(totals(page)).toContainText("Distancia1,9 km");
    await expect(page.getByRole("heading", { level: 2 })).toHaveText(["May 2026", "Abr 2026"]);
    await expect(cards(page)).toHaveCount(2);
    const first = cards(page).first();
    for (const text of [
      "Correr",
      "2 may 2026 · 10:00",
      "Actividad: Correr",
      "Distancia: 118 m",
      "Tiempo activo: 01:00",
      "Desnivel positivo: ",
      "Monte",
    ]) {
      await expect(first).toContainText(text);
    }
    await expect(first).not.toContainText("km/h");
    await expect(cards(page).last()).toContainText("Senda de la umbría");
    await expect(cards(page).last()).toContainText("Actividad: Senderismo");

    // El trazado, en grande: a todo el ancho de la tarjeta.
    const shape = await first.getByRole("img", { name: "Trazado de la ruta" }).boundingBox();
    const card = await first.boundingBox();
    expect(shape!.width).toBeGreaterThan(card!.width - 40);
    expect(await columns(page)).toBe(3);

    await first.click();
    await expect(page).toHaveURL(`${baseURL}/rutas/${run}`);
  });

  test("Cambiar entre lista y tarjetas: conserva filtros, rutas cargadas y selección", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!, many(55), "/rutas?vista=lista&actividad=correr");
    await button(page, "Cargar más").click();
    await expect(cards(page)).toHaveCount(50);
    await button(page, "Seleccionar").click();
    await boxes(page).nth(0).check();
    await boxes(page).nth(30).check();
    let asked = 0;
    page.on("request", (request) => {
      if (LIST.test(request.url())) asked++;
    });

    for (const name of ["Tarjetas", "Lista", "Tarjetas"]) {
      await tab(page, name).click();
      await expect(current(page)).toHaveText(name);
      await expect(boxes(page)).toHaveCount(50);
      await expect(boxes(page).nth(0)).toBeChecked();
      await expect(boxes(page).nth(30)).toBeChecked();
      await expect(main(page)).toContainText("2 rutas seleccionadas");
      await expect(page.getByLabel("Actividad", { exact: true })).toHaveValue("correr");
    }
    expect(asked).toBe(0);
    expect(new URL(page.url()).searchParams.get("actividad")).toBe("correr");
  });

  test("Cargar más tarjetas: añade las siguientes sin perder las anteriores ni el foco", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!, many(55));
    const more = button(page, "Cargar más");
    await expect(cards(page)).toHaveCount(25);
    const first = await cards(page).first().getAttribute("href");

    await more.focus();
    await page.keyboard.press("Enter");
    await expect(cards(page)).toHaveCount(50);
    await expect(more).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(cards(page)).toHaveCount(55);
    await expect(cards(page).nth(50)).toBeFocused();
    await expect(cards(page).first()).toHaveAttribute("href", first!);
  });

  test("Tarjeta sin miniatura: muestra en grande el icono de su actividad", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    await upload(page, jsonFile(line().map((p) => ({ ...p, north: 0 }))));

    await page.goto("/rutas?vista=tarjetas");

    const icon = cards(page).locator("[data-thumbnail=icono]");
    await expect(icon.locator("svg")).toBeVisible();
    expect((await icon.boundingBox())!.width).toBeGreaterThan(200);
    expect((await icon.locator("svg").boundingBox())!.width).toBeGreaterThanOrEqual(64);
    await expect(cards(page).getByRole("img", { name: "Trazado de la ruta" })).toHaveCount(0);
  });

  test("Estados de las tarjetas: sin rutas, sin resultados y con fallo, como en la lista", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!, []);
    await expect(main(page)).toContainText("Todavía no tienes rutas.");
    await expect(main(page).getByRole("link", { name: "Importar rutas" })).toBeVisible();

    await uploadTracks(page, two());
    await page.goto("/rutas?vista=tarjetas&actividad=bicicleta");
    await expect(main(page)).toContainText("Ninguna ruta cumple el filtro.");
    await button(page, "Quitar filtros").click();
    await expect(cards(page)).toHaveCount(2);

    await page.route(LIST, (route) => route.abort(), { times: 1 });
    await page.goto("/rutas?vista=tarjetas");
    await expect(page.getByRole("alert")).toContainText("No se puede conectar con el servicio");
    await button(page, "Reintentar").click();
    await expect(cards(page)).toHaveCount(2);
  });

  test("Tarjetas sin terceros: el navegador no pide nada a otros dominios", async ({
    page,
    baseURL,
    external,
  }) => {
    await open(page, baseURL!, many(30));
    await expect(cards(page)).toHaveCount(25);
    await button(page, "Cargar más").click();
    await expect(cards(page)).toHaveCount(30);
    await cards(page).last().scrollIntoViewIfNeeded();
    await page.waitForLoadState("networkidle");

    expect(external.requests).toEqual([]);
    expect(external.escaped()).toEqual([]);
  });

  test("Tarjetas accesibles: una columna a 360 px, foco visible y cifras anunciadas", async ({
    page,
    baseURL,
  }, testInfo) => {
    const [first, second] = await open(page, baseURL!, [
      track(at("2026-05-02T08:00:00Z"), "running", "Recorrido".repeat(20)),
      track(at("2026-05-01T08:00:00Z"), "walking", "Un nombre muy largo ".repeat(8), 901),
      track(at("2026-05-01T06:00:00Z"), "hiking"),
      track(at("2026-04-20T08:00:00Z"), "cycling", "Sola en su mes"),
    ]);
    await edit(page, first!, { etiquetas: ["Etiqueta".repeat(3), "Otra etiqueta de monte"] });
    await edit(page, second!, { etiquetas: ["Pinar"] });

    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      for (const [width, count] of [
        [360, 1],
        [768, 2],
        [1280, 3],
      ] as const) {
        await page.setViewportSize({ width, height: 800 });
        await page.reload();
        await expect(cards(page)).toHaveCount(4);
        expect(await columns(page), `${width}`).toBe(count);
        expect(await hasHorizontalScroll(page), `${width}`).toBe(false);
        await page.screenshot({
          path: testInfo.outputPath(`tarjetas-${colorScheme}-${width}.png`),
          fullPage: true,
        });
      }
    }

    await page.setViewportSize({ width: 360, height: 740 });
    await page.reload();
    await expect(cards(page)).toHaveCount(4);
    await expect(cards(page).first()).toHaveAccessibleName(
      /Distancia: 118 m.*Tiempo activo: 01:00.*Desnivel positivo: \d+ m/,
    );
    await tabOnto(page, cards(page).first());
    await page.keyboard.press("Tab");
    await expect(cards(page).nth(1)).toBeFocused();
    await expect(cards(page).nth(1)).not.toHaveCSS("outline-style", "none");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`${baseURL}/rutas/${second}`);

    // Seleccionando, cada casilla se identifica con su ruta.
    await page.goBack();
    await button(page, "Seleccionar").click();
    await expect(main(page).getByRole("checkbox", { name: /Sola en su mes/ })).toBeVisible();
    expect(await hasHorizontalScroll(page)).toBe(false);
    await page.screenshot({ path: testInfo.outputPath("tarjetas-seleccion.png"), fullPage: true });
  });
});

test.describe("Vista por defecto del historial", () => {
  test("Abrir la vista configurada: con «Calendario», «Rutas» abre el mensual", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!, two(), "/");
    await prefer(page, "calendario");
    await page.reload();

    await page.getByRole("banner").getByRole("link", { name: "Rutas" }).click();

    await expect(current(page)).toHaveText("Calendario");
    await expect(page.getByRole("heading", { name: "Mayo de 2026" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Mes", exact: true })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  test("Cuenta sin elegir vista: se ve la lista", async ({ page, baseURL }) => {
    await open(page, baseURL!, two(), "/rutas");

    await expect(current(page)).toHaveText("Lista");
    await expect(cards(page)).toHaveCount(2);
    await expect(cards(page).first()).toContainText("km/h");
  });

  test("Vista en la dirección: la elegida se mantiene y «Rutas» abre la configurada", async ({
    page,
    baseURL,
  }) => {
    const [run] = await open(page, baseURL!, two(), "/");
    await prefer(page, "tarjetas");
    await page.goto("/rutas");
    await expect(current(page)).toHaveText("Tarjetas");

    await tab(page, "Lista").click();
    await expect(page).toHaveURL(/vista=lista$/);
    await cards(page).first().click();
    await expect(page).toHaveURL(`${baseURL}/rutas/${run}`);
    await page.goBack();
    await expect(current(page)).toHaveText("Lista");
    await page.reload();
    await expect(current(page)).toHaveText("Lista");

    await page.getByRole("banner").getByRole("link", { name: "Rutas" }).click();
    await expect(current(page)).toHaveText("Tarjetas");
  });

  test("Vista no válida: se ignora y se ve la configurada", async ({ page, baseURL }) => {
    await open(page, baseURL!, two(), "/");
    await prefer(page, "tarjetas");

    await page.goto("/rutas?vista=mosaico");

    await expect(current(page)).toHaveText("Tarjetas");
    await expect(cards(page)).toHaveCount(2);
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  test("Fechas con el calendario por defecto: el calendario no las aplica y la lista sí", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!, two(), "/");
    await prefer(page, "calendario");

    await page.goto("/rutas?desde=2026-05-10");

    await expect(current(page)).toHaveText("Calendario");
    await expect(page.getByLabel("Desde")).toHaveCount(0);
    await expect(totals(page, "Totales del mes")).toContainText("Rutas1");
    await tab(page, "Lista").click();
    await expect(page.getByLabel("Desde")).toHaveValue("2026-05-10");
    await expect(main(page)).toContainText("Ninguna ruta cumple el filtro.");
  });
});

test.describe("Selección en las tarjetas", () => {
  test("Selección en tarjetas: envía dos con confirmación y mantiene las demás cargadas", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!, many(30));
    await button(page, "Cargar más").click();
    await expect(cards(page)).toHaveCount(30);
    await button(page, "Seleccionar").click();
    const kept = await boxes(page).count();
    await boxes(page).nth(0).check();
    await boxes(page).nth(1).check();

    await button(page, "Enviar a la papelera").click();
    await page.getByRole("dialog").getByRole("button", { name: "Enviar a la papelera" }).click();

    await expect(boxes(page)).toHaveCount(kept - 2);
    await expect(main(page)).toContainText("2 rutas enviadas a la papelera.");
    await expect(current(page)).toHaveText("Tarjetas");
  });

  test("con una sola ruta ofrece deshacerlo, como en la lista", async ({ page, baseURL }) => {
    await open(page, baseURL!);
    await button(page, "Seleccionar").click();
    await boxes(page).first().check();

    await button(page, "Enviar a la papelera").click();
    await expect(boxes(page)).toHaveCount(1);
    await button(page, "Deshacer").click();

    await expect(boxes(page)).toHaveCount(2);
  });
});
