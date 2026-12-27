import type { Page } from "@playwright/test";
import { jsonFile, line } from "../../apps/api/test/fixtures/tracks.ts";
import { expect, test } from "./fixtures.ts";
import { review, tabOnto } from "./organizar.ts";
import {
  at,
  hasHorizontalScroll,
  newPerson,
  tabTo,
  track,
  upload,
  uploadTracks,
} from "./rutas.ts";

const cards = (page: Page) => page.getByRole("main").locator("a[href^='/rutas/']");
const totals = (page: Page, name = "Totales") => page.locator(`dl[aria-label="${name}"]`);
const activity = (page: Page) => page.getByLabel("Actividad");
const LIST = /\/api\/v1\/rutas(\?.*)?$/;

/** Una carrera el 2 de mayo y una caminata con nombre el 20 de abril. */
const two = () => [
  track(at("2026-05-02T08:00:00Z")),
  track(at("2026-04-20T08:00:00Z"), "hiking", "Senda de la umbría", 901),
];

async function open(page: Page, baseURL: string, tracks = two(), path = "/rutas") {
  await newPerson(page, baseURL);
  const ids = tracks.length ? await uploadTracks(page, tracks) : [];
  await page.goto(path);
  return ids;
}

test.describe("Página del historial", () => {
  test("Ver el historial: totales y rutas por meses, cada una con su detalle", async ({
    page,
    baseURL,
  }) => {
    const [run] = await open(page, baseURL!);

    await expect(totals(page)).toContainText("Rutas2");
    await expect(totals(page)).toContainText("Distancia1,9 km");
    await expect(totals(page)).toContainText("Tiempo16:00");
    await expect(totals(page)).toContainText("Desnivel positivo");
    await expect(page.getByRole("heading", { level: 2 })).toHaveText(["May 2026", "Abr 2026"]);
    await expect(cards(page)).toHaveCount(2);
    for (const text of ["Correr", "2 may 2026 · 10:00", "118 m", "01:00", "7,1 km/h"]) {
      await expect(cards(page).first()).toContainText(text);
    }
    await expect(cards(page).last()).toContainText("Senda de la umbría");
    await expect(cards(page).first().getByRole("img", { name: "Trazado de la ruta" })).toBeVisible();

    await cards(page).first().click();
    await expect(page).toHaveURL(`${baseURL}/rutas/${run}`);
  });

  test("Cargar más: añade las siguientes sin perder las anteriores ni el foco", async ({
    page,
    baseURL,
  }) => {
    await open(
      page,
      baseURL!,
      Array.from({ length: 55 }, (_, i) => track(i * 3600)),
    );
    const more = page.getByRole("button", { name: "Cargar más" });
    await expect(cards(page)).toHaveCount(25);
    await expect(totals(page)).toContainText("Rutas55");
    const first = await cards(page).first().getAttribute("href");

    await more.focus();
    await page.keyboard.press("Enter");
    await expect(cards(page)).toHaveCount(50);
    await expect(more).toBeFocused();

    await page.keyboard.press("Enter");
    await expect(cards(page)).toHaveCount(55);
    await expect(more).toHaveCount(0);
    // Sin botón, el foco queda en la primera de las nuevas.
    await expect(cards(page).nth(50)).toBeFocused();
    await expect(cards(page).first()).toHaveAttribute("href", first!);
  });

  test("Historial vacío: lo explica y ofrece importar", async ({ page, baseURL }) => {
    await open(page, baseURL!, []);

    await expect(page.getByRole("main")).toContainText("Todavía no tienes rutas");
    await page.getByRole("link", { name: "Importar rutas" }).click();
    await expect(page).toHaveURL(/\/importar$/);
  });

  test("Sin miniatura: se ve el icono de la actividad", async ({ page, baseURL }) => {
    await newPerson(page, baseURL!);
    await upload(page, jsonFile(line().map((p) => ({ ...p, north: 0 }))));

    await page.goto("/rutas");

    await expect(cards(page).locator("[data-thumbnail=icono] svg")).toBeVisible();
    await expect(cards(page).getByRole("img", { name: "Trazado de la ruta" })).toHaveCount(0);
  });

  test("Fallo al cargar el historial: error con «Reintentar»", async ({ page, baseURL }) => {
    await newPerson(page, baseURL!);
    await uploadTracks(page, two());
    await page.route(LIST, (route) => route.abort(), { times: 1 });

    await page.goto("/rutas");

    await expect(page.getByRole("alert")).toContainText("No se puede conectar con el servicio");
    await page.getByRole("button", { name: "Reintentar" }).click();
    await expect(cards(page)).toHaveCount(2);
  });
});

test.describe("Filtros en la página", () => {
  test("Filtrar y volver: se conservan al volver atrás y al recargar", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!);
    const applied = async () => {
      await expect(cards(page)).toHaveCount(1);
      await expect(activity(page)).toHaveValue("senderismo");
      await expect(page.getByLabel("Desde")).toHaveValue("2026-04-01");
      await expect(totals(page)).toContainText("Rutas1");
    };

    await activity(page).selectOption("senderismo");
    await page.getByLabel("Desde").fill("2026-04-01");
    await applied();
    await expect(page).toHaveURL(/actividad=senderismo&desde=2026-04-01/);
    await cards(page).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Senda de la umbría");
    await page.goBack();
    await applied();
    await page.reload();
    await applied();
  });

  test("Filtro sin resultados: lo indica y ofrece quitarlo", async ({ page, baseURL }) => {
    await open(page, baseURL!);

    await activity(page).selectOption("bicicleta");

    await expect(page.getByRole("main")).toContainText("Ninguna ruta cumple el filtro.");
    await page.getByRole("button", { name: "Quitar filtros" }).click();
    await expect(cards(page)).toHaveCount(2);
    await expect(activity(page)).toHaveValue("");
  });

  test("Dirección manipulada: se ignora lo que no vale y la página funciona", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!, two(), "/rutas?actividad=volar&desde=2026-02-30&hasta=ayer");

    await expect(cards(page)).toHaveCount(2);
    await expect(activity(page)).toHaveValue("");
    await expect(page.getByLabel("Desde")).toHaveValue("");
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  test("«Este mes» y «Este año» ponen las fechas", async ({ page, baseURL }) => {
    await page.clock.setFixedTime(new Date("2026-05-15T12:00:00Z"));
    await open(page, baseURL!);

    await page.getByRole("button", { name: "Este mes" }).click();
    await expect(page).toHaveURL(/desde=2026-05-01&hasta=2026-05-31/);
    await expect(cards(page)).toHaveCount(1);
    await page.getByRole("button", { name: "Este año" }).click();
    await expect(page.getByLabel("Hasta")).toHaveValue("2026-12-31");
    await expect(cards(page)).toHaveCount(2);

    await page.getByLabel("Hasta").fill("2025-01-01");
    await expect(page.getByRole("main")).toContainText("No puede ser anterior a «Desde»");
    await expect(cards(page)).toHaveCount(2);
  });
});

const month = (page: Page, name: string) => page.getByRole("heading", { level: 2, name });
const day = (page: Page, date: string) =>
  page.getByRole("button", { name: new RegExp(`^${date}:`) });
const dayRoutes = (page: Page, date: string) =>
  page.getByRole("region", { name: `Rutas del ${date}` });

test.describe("Calendario en la página", () => {
  test("Elegir un día: sus rutas aparecen debajo, también si solo hay una", async ({
    page,
    baseURL,
  }) => {
    const [run] = await open(page, baseURL!, two(), "/rutas?vista=calendario");
    await expect(month(page, "Mayo de 2026")).toBeVisible();
    await expect(page.getByRole("columnheader")).toHaveText([
      "Llunes",
      "Mmartes",
      "Xmiércoles",
      "Jjueves",
      "Vviernes",
      "Ssábado",
      "Ddomingo",
    ]);

    await day(page, "2 de mayo de 2026").click();

    const routes = dayRoutes(page, "2 de mayo de 2026");
    await expect(routes.getByRole("link")).toHaveCount(1);
    await routes.getByRole("link").click();
    await expect(page).toHaveURL(`${baseURL}/rutas/${run}`);
  });

  test("Cambiar de mes: cambian los días y los totales, y la dirección lo conserva", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!, two(), "/rutas?vista=calendario");
    await expect(totals(page, "Totales del mes")).toContainText("Distancia118 m");

    await page.getByRole("button", { name: "Mes anterior" }).click();

    await expect(month(page, "Abril de 2026")).toBeVisible();
    await expect(totals(page, "Totales del mes")).toContainText("Distancia1,8 km");
    await expect(day(page, "20 de abril de 2026")).toBeVisible();
    await expect(page).toHaveURL(/mes=2026-04/);
    await page.reload();
    await expect(month(page, "Abril de 2026")).toBeVisible();
    await page.getByRole("button", { name: "Mes siguiente" }).click();
    await page.getByRole("button", { name: "Mes siguiente" }).click();
    await expect(month(page, "Junio de 2026")).toBeVisible();
    await expect(page.getByRole("main")).toContainText("No hay rutas en este mes.");
  });

  test("Filtros del calendario: se aplica la actividad y no las fechas", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!, two(), "/rutas?actividad=senderismo&desde=2026-05-01");
    await expect(page.getByRole("main")).toContainText("Ninguna ruta cumple el filtro.");

    await page.getByRole("link", { name: "Calendario" }).click();

    await expect(activity(page)).toHaveValue("senderismo");
    await expect(page.getByLabel("Desde")).toHaveCount(0);
    // La caminata es anterior a la fecha elegida y se ve.
    await expect(month(page, "Abril de 2026")).toBeVisible();
    await expect(day(page, "20 de abril de 2026")).toBeVisible();
    await page.getByRole("link", { name: "Lista" }).click();
    await expect(page.getByLabel("Desde")).toHaveValue("2026-05-01");
    await expect(activity(page)).toHaveValue("senderismo");
  });
});

test.describe("Historial accesible", () => {
  test("Historial con teclado: filtrar, cambiar de vista y de mes, y abrir una ruta", async ({
    page,
    baseURL,
  }) => {
    const [run] = await open(page, baseURL!);
    await expect(cards(page)).toHaveCount(2);

    await tabTo(page, "select");
    await page.keyboard.press("c");
    await expect(activity(page)).toHaveValue("correr");
    await expect(cards(page)).toHaveCount(1);

    await page.goto("/rutas");
    await tabTo(page, "a[href*='vista=calendario']");
    await page.keyboard.press("Enter");
    await expect(month(page, "Mayo de 2026")).toBeVisible();
    await tabTo(page, "main button");
    await page.keyboard.press("Enter");
    await expect(month(page, "Abril de 2026")).toBeVisible();
    await expect(day(page, "20 de abril de 2026")).toBeVisible();
    await tabTo(page, "button[aria-label]");
    await page.keyboard.press("Enter");
    await expect(dayRoutes(page, "20 de abril de 2026").getByRole("link")).toHaveCount(1);

    await page.goto("/rutas");
    await expect(cards(page)).toHaveCount(2);
    await tabTo(page, "main a[href^='/rutas/']");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`${baseURL}/rutas/${run}`);
  });

  test("Historial en el móvil: sin desplazamiento horizontal y con los días señalados", async ({
    page,
    baseURL,
  }, testInfo) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await open(page, baseURL!, [
      track(at("2026-05-02T08:00:00Z"), "running", "Recorrido".repeat(20)),
      track(at("2026-05-02T12:00:00Z"), "hiking"),
      track(at("2026-05-02T16:00:00Z"), "cycling"),
      track(at("2026-05-09T08:00:00Z"), "walking", "Un nombre muy largo ".repeat(8), 901),
    ]);

    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      for (const [name, path] of [
        ["lista", "/rutas"],
        ["calendario", "/rutas?vista=calendario&mes=2026-05&dia=2026-05-02"],
      ] as const) {
        for (const width of [360, 1280]) {
          await page.setViewportSize({ width, height: 800 });
          await page.goto(path);
          await expect(cards(page).first()).toBeVisible();
          expect(await hasHorizontalScroll(page)).toBe(false);
          await page.screenshot({
            path: testInfo.outputPath(`${name}-${colorScheme}-${width}.png`),
            fullPage: true,
          });
        }
      }
    }
    await page.setViewportSize({ width: 360, height: 740 });
    await expect(day(page, "2 de mayo de 2026").locator("svg")).toHaveCount(3);
    await expect(day(page, "9 de mayo de 2026").locator("svg")).toHaveCount(1);
    // Sin sitio para la unidad: siempre kilómetros, también por debajo de uno.
    await expect(day(page, "2 de mayo de 2026").getByText("0,4", { exact: true })).toBeVisible();
    await expect(page.getByText("Distancias en kilómetros.")).toBeVisible();
  });

  test("Días descritos: fecha, cuántas rutas, actividades y distancia", async ({
    page,
    baseURL,
  }) => {
    await open(
      page,
      baseURL!,
      [track(at("2026-05-02T08:00:00Z")), track(at("2026-05-02T12:00:00Z"), "hiking")],
      "/rutas?vista=calendario",
    );

    await expect(
      page.getByRole("button", {
        name: "2 de mayo de 2026: 2 rutas, Correr y Senderismo, 236 m",
        exact: true,
      }),
    ).toBeVisible();
  });
});

test.describe("Acceso al historial y al detalle", () => {
  const link = (page: Page) =>
    page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Rutas" });

  test("Enlace «Rutas»: solo con la sesión iniciada", async ({ page, baseURL }) => {
    await page.goto("/");
    await expect(page.getByRole("banner").getByRole("link", { name: "Entrar" })).toBeVisible();
    await expect(link(page)).toHaveCount(0);

    await newPerson(page, baseURL!);

    await link(page).click();
    await expect(page.getByRole("heading", { level: 1, name: "Rutas" })).toBeVisible();
  });

  test("De la importación al detalle: de una ruta nueva y de una repetida", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    for (const state of ["Importada", "Repetida, omitida"]) {
      await page.goto("/importar");
      await page
        .getByLabel("Archivos JSON o GPX")
        .setInputFiles({ name: "ruta.json", mimeType: "application/json", buffer: jsonFile() });
      await expect(page.getByRole("main")).toContainText(state);

      await page.getByRole("link", { name: "Ver la ruta" }).click();

      await expect(page).toHaveURL(/\/rutas\/\d+$/);
      await expect(page.getByRole("heading", { level: 1, name: "Correr" })).toBeVisible();
    }
  });
});

test.describe("Calendario anual en la página", () => {
  const YEAR = /\/api\/v1\/rutas\/calendario\/anual/;
  const link = (page: Page, name: string) =>
    page.getByRole("navigation", { name: "Calendario" }).getByRole("link", { name });
  const months = (page: Page) => page.getByRole("button", { name: /^\p{L}+ de \d{4}: /u });
  const monthButton = (page: Page, name: string) =>
    page.getByRole("button", { name: new RegExp(`^${name}:`) });
  const year = (page: Page, name: string) => page.getByRole("heading", { level: 2, name });

  test("Ver el año: doce meses con los días marcados y los totales", async ({ page, baseURL }) => {
    await open(page, baseURL!, two(), "/rutas?vista=calendario");
    await expect(month(page, "Mayo de 2026")).toBeVisible();

    await link(page, "Año").click();

    await expect(year(page, "2026")).toBeVisible();
    await expect(months(page)).toHaveCount(12);
    await expect(totals(page, "Totales del año")).toContainText("Rutas2");
    await expect(monthButton(page, "Mayo de 2026").locator("[data-marked]")).toHaveText("2");
    await expect(monthButton(page, "Abril de 2026").locator("[data-marked]")).toHaveText("20");
    await expect(page.locator("[data-marked]")).toHaveCount(2);
    await expect(page.getByRole("link", { name: "Calendario" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await link(page, "Mes").click();
    await expect(month(page, "Mayo de 2026")).toBeVisible();
  });

  test("Abrir un mes: con los mismos filtros, y al volver el mismo año", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!, two(), "/rutas?vista=anual&anio=2026&actividad=senderismo");
    await expect(totals(page, "Totales del año")).toContainText("Rutas1");

    await monthButton(page, "Abril de 2026").click();

    await expect(month(page, "Abril de 2026")).toBeVisible();
    await expect(activity(page)).toHaveValue("senderismo");
    await page.goBack();
    await expect(year(page, "2026")).toBeVisible();
    await expect(months(page)).toHaveCount(12);
  });

  test("Cambiar de año: cambian meses y totales, y se conserva al recargar", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!, two(), "/rutas?vista=anual");
    await expect(totals(page, "Totales del año")).toContainText("Rutas2");

    await page.getByRole("button", { name: "Año anterior" }).click();

    await expect(totals(page, "Totales del año")).toContainText("Rutas0");
    await page.reload();
    await expect(year(page, "2025")).toBeVisible();
    await expect(monthButton(page, "Mayo de 2025")).toBeVisible();

    // La pestaña de la vista en la que ya se está no pierde el año.
    await page.getByRole("link", { name: "Calendario" }).click();
    await expect(page).toHaveURL(/vista=anual&anio=2025$/);
    await expect(months(page)).toHaveCount(12);
  });

  test("Año vacío: doce meses sin marcas y el aviso", async ({ page, baseURL }) => {
    await open(page, baseURL!, two(), "/rutas?vista=anual&anio=2020");

    await expect(months(page)).toHaveCount(12);
    await expect(page.locator("[data-marked]")).toHaveCount(0);
    await expect(page.getByRole("main")).toContainText("No hay rutas en este año.");
  });

  test("Fallo al cargar el año: error con «Reintentar»", async ({ page, baseURL }) => {
    await newPerson(page, baseURL!);
    await uploadTracks(page, two());
    await page.route(YEAR, (route) => route.abort(), { times: 1 });

    await page.goto("/rutas?vista=anual");

    await expect(page.getByRole("alert")).toContainText("No se puede conectar con el servicio");
    await page.getByRole("button", { name: "Reintentar" }).click();
    await expect(months(page)).toHaveCount(12);
  });

  test("Año accesible: cada mes se anuncia, se abre con teclado y cabe a 360", async ({
    page,
    baseURL,
  }, testInfo) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await open(page, baseURL!, two(), "/rutas?vista=anual");

    await expect(monthButton(page, "Mayo de 2026")).toHaveAccessibleName(
      "Mayo de 2026: 1 ruta, 118 m",
    );
    await expect(monthButton(page, "Junio de 2026")).toHaveAccessibleName(
      "Junio de 2026: 0 rutas, 0 m",
    );
    expect(await hasHorizontalScroll(page)).toBe(false);
    await review(page, testInfo, "anual");
    await tabOnto(page, monthButton(page, "Abril de 2026"));
    await page.keyboard.press("Enter");
    await expect(month(page, "Abril de 2026")).toBeVisible();
  });
});
