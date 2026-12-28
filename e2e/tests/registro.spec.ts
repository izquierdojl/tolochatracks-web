import type { Page } from "@playwright/test";
import { gpxFile, line } from "../../apps/api/test/fixtures/tracks.ts";
import { createPerson, signIn, userMenu } from "./accounts.ts";
import { expect, test } from "./fixtures.ts";
import { review, tabOnto } from "./organizar.ts";
import { hasHorizontalScroll, newPerson, tabTo, uploadTracks } from "./rutas.ts";

const main = (page: Page) => page.getByRole("main");
const entries = (page: Page) => main(page).getByRole("list", { name: "Entradas del registro" });
const entry = (page: Page, text: string | RegExp) =>
  entries(page).getByRole("listitem").filter({ hasText: text });
const importInput = (page: Page) => page.getByLabel("Archivos JSON o GPX");
const fileItem = (page: Page, name: string) =>
  page
    .getByRole("list", { name: "Archivos" })
    .locator(":scope > li")
    .filter({ has: page.getByRole("heading", { name, exact: true }) });

async function openImport(page: Page) {
  await page.getByRole("link", { name: "Importar", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Importar" })).toBeVisible();
}

async function uploadAs(
  page: Page,
  file: Buffer,
  headers: Record<string, string> = {},
): Promise<{ id: number }[]> {
  const res = await page.request.post("/api/v1/importaciones", {
    data: file,
    headers: { "Content-Type": "application/octet-stream", ...headers },
  });
  expect(res.status()).toBe(200);
  const body = (await res.json()) as { resultados: { ruta: { id: number } | null }[] };
  return body.resultados.flatMap((r) => (r.ruta ? [{ id: r.ruta.id }] : []));
}

async function waitForImports(page: Page, count: number) {
  await expect
    .poll(async () => {
      const res = await page.request.get("/api/v1/registro?tipo=importacion");
      if (res.status() !== 200) return 0;
      return ((await res.json()) as { entradas: unknown[] }).entradas.length;
    })
    .toBeGreaterThanOrEqual(count);
}

test.describe("Página del registro", () => {
  test("Ver una importación de la app: fecha, origen App, resultado y enlace a la ruta", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    const uploaded = await uploadAs(page, gpxFile(), { "User-Agent": "TolochaTracks/0.14.0" });
    const routeId = uploaded[0]!.id;
    await page.goto("/registro");
    await expect(page.getByRole("heading", { level: 1, name: "Registro" })).toBeVisible();

    const item = entry(page, "Importación");
    await expect(item).toBeVisible();
    await expect(item).toContainText(/\d{1,2} [a-z]{3} \d{4} · \d{2}:\d{2}/);
    await expect(item).toContainText("App");
    await expect(item).toContainText("Importada");
    await expect(item.locator(`a[href="/rutas/${routeId}"]`)).toBeVisible();
  });

  test("Desplegar un lote: se ven las rutas y se carga la página siguiente", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    const tracks = Array.from({ length: 101 }, (_, i) => ({
      segments: [line(2, 2, 1, i * 3600)],
    }));
    await uploadTracks(page, tracks);
    await page.goto("/registro");

    const item = entry(page, "101 rutas");
    await expect(item).toBeVisible();
    await item.getByRole("button", { name: "Ver detalle" }).click();
    const routes = item.getByRole("list", { name: "Rutas de la entrada" });
    await expect(routes.locator(":scope > li")).toHaveCount(100);
    await item.getByRole("button", { name: "Cargar más" }).click();
    await expect(routes.locator(":scope > li")).toHaveCount(101);
  });

  test("Ruta sin enlace: en la papelera o eliminada no se enlaza con el detalle", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    const trashed = await uploadAs(
      page,
      gpxFile([{ name: "En la papelera", type: "running", segments: [line()] }]),
      { "X-Nombre-Archivo": encodeURIComponent("papelera.gpx") },
    );
    const deleted = await uploadAs(
      page,
      gpxFile([{ name: "Eliminada", type: "running", segments: [line(61, 2, 1, 3600)] }]),
      { "X-Nombre-Archivo": encodeURIComponent("eliminada.gpx") },
    );
    const trash = (ids: number[]) =>
      page.request.post("/api/v1/rutas/papelera", { data: { rutas: ids } });
    expect((await trash([trashed[0]!.id, deleted[0]!.id])).status()).toBe(204);
    expect(
      (await page.request.delete(`/api/v1/papelera/${deleted[0]!.id}`)).status(),
    ).toBe(204);

    await page.goto("/registro");
    const trashedEntry = entry(page, "papelera.gpx");
    await expect(trashedEntry).toContainText("En la papelera");
    await expect(trashedEntry.locator(`a[href="/rutas/${trashed[0]!.id}"]`)).toHaveCount(0);
    // Al eliminarse definitivamente desaparecen su nombre y el del archivo, y no se enlaza.
    await expect(main(page).locator(`a[href="/rutas/${deleted[0]!.id}"]`)).toHaveCount(0);
    await expect(main(page)).not.toContainText("Eliminada");
    await expect(main(page)).not.toContainText("eliminada.gpx");
  });

  test("Filtrar y recargar: se conservan los filtros y sus resultados", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    await uploadAs(page, gpxFile(), {
      "User-Agent": "TolochaTracks/0.14.0",
      "X-Nombre-Archivo": encodeURIComponent("bueno.gpx"),
    });
    const bad = await page.request.post("/api/v1/importaciones", {
      data: Buffer.from("no es un gpx"),
      headers: {
        "Content-Type": "application/octet-stream",
        "User-Agent": "TolochaTracks/0.14.0",
        "X-Nombre-Archivo": encodeURIComponent("malo.gpx"),
      },
    });
    expect(bad.status()).toBe(422);
    await waitForImports(page, 2);

    await page.goto("/registro");
    await page.getByLabel("Tipo").selectOption("importacion");
    await expect(page).toHaveURL(/tipo=importacion/);
    await page.getByLabel("Solo errores").click();
    await expect(page).toHaveURL(/errores=true/);
    await expect(page.getByLabel("Solo errores")).toBeChecked();
    await expect(entry(page, "malo.gpx")).toContainText("Error");
    await expect(entry(page, "bueno.gpx")).toHaveCount(0);

    await page.reload();
    await expect(page.getByLabel("Tipo")).toHaveValue("importacion");
    await expect(page.getByLabel("Solo errores")).toBeChecked();
    await expect(entry(page, "malo.gpx")).toContainText("Error");
    await expect(entry(page, "bueno.gpx")).toHaveCount(0);
  });

  test("Vaciar desde la página: avisa de todo y solo ocurre si se confirma", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    await uploadTracks(page, [{ segments: [line()] }]);
    await page.goto("/registro");
    await expect(entry(page, "Importación")).toBeVisible();

    await main(page).getByRole("button", { name: "Vaciar registro" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("también las que ocultan los filtros");
    await expect(dialog).toContainText("No se puede deshacer");
    await dialog.getByRole("button", { name: "Cancelar" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(entry(page, "Importación")).toBeVisible();

    await main(page).getByRole("button", { name: "Vaciar registro" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Vaciar registro" }).click();
    await expect(page.getByText("Registro vaciado.")).toBeVisible();
    await expect(entries(page).getByRole("listitem")).toHaveCount(1);
    await expect(entry(page, "Vaciado del registro")).toBeVisible();
    await expect(entry(page, "Importación")).toHaveCount(0);
  });

  test("Estados del registro: carga, vacío, sin resultados y error con Reintentar", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    await uploadTracks(page, [{ segments: [line()] }]);
    let mode: "hold" | "continue" | "error" | "empty" = "hold";
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/api/v1/registro**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path !== "/api/v1/registro") return route.continue();
      if (mode === "hold") {
        await gate;
        return route.continue();
      }
      if (mode === "error") {
        return route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({
            error: { code: "INTERNAL_ERROR", message: "Fallo de prueba", details: [] },
          }),
        });
      }
      if (mode === "empty") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ entradas: [], siguiente: null }),
        });
      }
      return route.continue();
    });

    await page.goto("/registro");
    await expect(main(page).getByText("Cargando…")).toBeVisible();
    mode = "continue";
    release();
    await expect(entry(page, "Importación")).toBeVisible();

    mode = "error";
    await page.reload();
    await expect(main(page).getByRole("alert")).toContainText("Fallo de prueba");
    mode = "continue";
    await main(page).getByRole("button", { name: "Reintentar" }).click();
    await expect(entry(page, "Importación")).toBeVisible();

    mode = "empty";
    await page.reload();
    await expect(main(page)).toContainText("Todavía no hay actividad en tu cuenta.");
    await page.getByLabel("Tipo").selectOption("ruta");
    await expect(main(page)).toContainText("Ninguna entrada cumple el filtro.");
    mode = "continue";
    await main(page).getByRole("button", { name: "Quitar filtros" }).click();
    await expect(entry(page, "Importación")).toBeVisible();
  });

  test("Registro accesible: teclado, 360 píxeles y nombres largos sin desplazamiento", async ({
    page,
    baseURL,
  }, testInfo) => {
    const person = await createPerson(baseURL!, {
      name: "Nombre-muy-largo-sin-espacios-de-la-sierra-de-Tolocha-en-el-Bajo-Aragón",
    });
    await signIn(page, person);
    const longName = `${"recorrido_con_un_nombre_larguisimo_".repeat(5)}.gpx`;
    const longRoute = `${"Senda de la umbría y el pinar ".repeat(8)}`;
    await uploadAs(
      page,
      gpxFile([{ name: longRoute, type: "running", segments: [line()] }]),
      { "X-Nombre-Archivo": encodeURIComponent(longName) },
    );
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/registro");
    await expect(page.getByRole("heading", { level: 1, name: "Registro" })).toBeVisible();
    expect(await hasHorizontalScroll(page)).toBe(false);

    await tabTo(page, "select");
    await page.keyboard.press("ArrowDown");
    await expect(page).toHaveURL(/tipo=importacion/);
    // Con la lista filtrada ya cargada, y sin confundir el botón con el menú de usuario.
    await expect(entries(page).getByRole("listitem")).toHaveCount(1);
    await tabOnto(page, entry(page, "Importación").getByRole("button", { name: "Ver detalle" }));
    await page.keyboard.press("Enter");
    await expect(page.getByRole("list", { name: "Rutas de la entrada" })).toBeVisible();
    expect(await hasHorizontalScroll(page)).toBe(false);

    await page.reload();
    await tabOnto(page, main(page).getByRole("button", { name: "Vaciar registro" }));
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(await hasHorizontalScroll(page)).toBe(false);
    await review(page, testInfo, "registro");
  });

  test("Nombre con acentos: la web envía el nombre al importar, reemplazar y restaurar", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    await openImport(page);
    const name = "Peñarroya ⛰️.gpx";
    const file = { name, mimeType: "application/gpx+xml", buffer: gpxFile() };

    const firstRequest = page.waitForRequest((req) => req.url().includes("/api/v1/importaciones"));
    await importInput(page).setInputFiles(file);
    expect((await firstRequest).headers()["x-nombre-archivo"]).toBe(encodeURIComponent(name));
    await expect(fileItem(page, name)).toContainText("Importada");

    await importInput(page).setInputFiles(file);
    await expect(fileItem(page, name)).toContainText("Repetida, omitida");
    const replaceRequest = page.waitForRequest(
      (req) => req.url().includes("/api/v1/importaciones") && req.url().includes("reemplazar="),
    );
    await fileItem(page, name).getByRole("button", { name: "Reemplazar" }).click();
    expect((await replaceRequest).headers()["x-nombre-archivo"]).toBe(encodeURIComponent(name));
    await expect(fileItem(page, name)).toContainText("Reemplazada");

    const listed = await page.request.get("/api/v1/rutas");
    const id = ((await listed.json()) as { rutas: { id: number }[] }).rutas[0]!.id;
    expect(
      (await page.request.post("/api/v1/rutas/papelera", { data: { rutas: [id] } })).status(),
    ).toBe(204);
    await importInput(page).setInputFiles(file);
    await expect(fileItem(page, name)).toContainText("En la papelera");
    const restoreRequest = page.waitForRequest(
      (req) => req.url().includes("/api/v1/importaciones") && req.url().includes("restaurar="),
    );
    await fileItem(page, name).getByRole("button", { name: "Restaurar" }).click();
    expect((await restoreRequest).headers()["x-nombre-archivo"]).toBe(encodeURIComponent(name));
    await expect(fileItem(page, name)).toContainText("Restaurada");

    await page.goto("/registro");
    await expect(main(page)).toContainText(name);
  });

  test("Enlace «Registro»: está en el menú de usuario y abre la actividad de la cuenta", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    await uploadTracks(page, [{ segments: [line()] }]);

    await userMenu(page).click();
    const link = page.getByRole("banner").getByRole("link", { name: "Registro" });
    await expect(link).toBeVisible();
    await link.click();

    await expect(page.getByRole("heading", { level: 1, name: "Registro" })).toBeVisible();
    await expect(entry(page, "Importación")).toBeVisible();
  });
});
