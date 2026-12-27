import type { Page } from "@playwright/test";
import { gpxFile, jsonFile, line } from "../../apps/api/test/fixtures/tracks.ts";
import { expect, test } from "./fixtures.ts";
import { card, cards, main, open, review, sendToTrash } from "./organizar.ts";
import { tabTo, upload } from "./rutas.ts";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const rows = (page: Page) =>
  page.getByRole("list", { name: "Rutas borradas" }).getByRole("listitem");
const box = (page: Page, name: string) => page.getByRole("checkbox", { name: new RegExp(name) });
const dialog = (page: Page) => page.getByRole("dialog");
const status = (page: Page, text: string) => page.getByRole("status").filter({ hasText: text });

/** Las tres rutas, ya en la papelera. */
async function trashed(page: Page, baseURL: string) {
  const ids = await open(page, baseURL);
  await sendToTrash(page, ids);
  await page.goto("/papelera");
  await expect(rows(page)).toHaveCount(3);
  return ids;
}

test.describe("Borrar desde la web", () => {
  test("Borrar y deshacer: se anuncia en el historial y la ruta vuelve", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!);
    await page.goto("/rutas");
    await card(page, "Senda").click();

    await button(page, "Enviar a la papelera").click();

    await expect(page).toHaveURL(/\/rutas$/);
    await expect(status(page, "Ruta enviada a la papelera.")).toHaveCount(1);
    await expect(cards(page)).toHaveCount(2);
    await button(page, "Deshacer").click();
    await expect(cards(page)).toHaveCount(3);
    await expect(status(page, "Ruta restaurada.")).toHaveCount(1);
    await expect(button(page, "Cerrar aviso")).toBeFocused();
    await button(page, "Cerrar aviso").click();
    await expect(button(page, "Cerrar aviso")).toHaveCount(0);
  });

  test("Borrar varias: indica cuántas y el plazo, y solo si se confirma", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!);
    await page.goto("/rutas");
    await button(page, "Seleccionar").click();
    await button(page, "Seleccionar todas").click();

    await button(page, "Enviar a la papelera").click();

    await expect(dialog(page)).toContainText("Vas a enviar 3 rutas a la papelera");
    await expect(dialog(page)).toContainText("durante 30 días");
    await button(page, "Cancelar").click();
    await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(3);
    await button(page, "Enviar a la papelera").click();
    await dialog(page).getByRole("button", { name: "Enviar a la papelera" }).click();
    await expect(status(page, "3 rutas enviadas a la papelera.")).toHaveCount(1);
    await expect(main(page)).toContainText("Todavía no tienes rutas");
    await expect(button(page, "Deshacer")).toHaveCount(0);
  });
});

test.describe("Página de la papelera", () => {
  test("Restaurar varias: desaparecen, se anuncia y vuelven al historial", async ({
    page,
    baseURL,
  }) => {
    await trashed(page, baseURL!);
    await expect(rows(page).first()).toContainText("Quedan 30 días");

    await box(page, "Senda").check();
    await expect(page.getByRole("group", { name: "Acciones" })).toContainText(/1 seleccionada(?!s)/);
    await box(page, "Pinar").check();
    await button(page, "Restaurar").click();

    await expect(rows(page)).toHaveCount(1);
    await expect(status(page, "2 rutas restauradas.")).toHaveCount(1);
    await page.getByRole("link", { name: "Volver al historial" }).click();
    await expect(cards(page)).toHaveCount(2);
  });

  test("Confirmar el borrado definitivo: de una y de toda la papelera", async ({
    page,
    baseURL,
  }) => {
    await trashed(page, baseURL!);
    const destroy = page.getByRole("button", { name: /^Eliminar definitivamente Senda/ });

    await destroy.click();
    await expect(dialog(page)).toContainText("Se borrará 1 ruta definitivamente");
    await expect(dialog(page)).toContainText("No se puede deshacer");
    await button(page, "Cancelar").click();
    await expect(rows(page)).toHaveCount(3);
    await destroy.click();
    await button(page, "Eliminar").click();
    await expect(rows(page)).toHaveCount(2);

    await button(page, "Vaciar papelera").click();
    await expect(dialog(page)).toContainText("Se borrarán 2 rutas definitivamente");
    await button(page, "Cancelar").click();
    await expect(rows(page)).toHaveCount(2);
    await button(page, "Vaciar papelera").click();
    await button(page, "Vaciar").click();
    await expect(main(page)).toContainText("La papelera está vacía.");
  });

  test("Aviso del original compartido: al eliminar rutas de un GPX y no de un JSON", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!, []);
    const json = await upload(page, jsonFile(line(61, 2, 1, 7200), { id: "ficticia-json" }));
    await sendToTrash(page, json);
    await page.goto("/papelera");
    const warning = dialog(page).getByText(/El archivo original de un GPX se conserva/);
    await button(page, "Vaciar papelera").click();
    await expect(dialog(page)).toBeVisible();
    await expect(warning).toHaveCount(0);
    await button(page, "Cancelar").click();

    await sendToTrash(page, await upload(page, gpxFile()));
    await page.reload();

    await button(page, "Vaciar papelera").click();
    await expect(warning).toBeVisible();
  });

  test("Estados de la papelera: vacía, o el error con «Reintentar»", async ({ page, baseURL }) => {
    await open(page, baseURL!, []);
    await page.route("**/api/v1/papelera", (route) => route.abort(), { times: 1 });

    await page.goto("/papelera");

    await expect(page.getByRole("alert")).toContainText("No se puede conectar con el servicio");
    await button(page, "Reintentar").click();
    await expect(main(page)).toContainText("La papelera está vacía.");
  });

  test("Papelera accesible: con el teclado, a 360 píxeles y con nombres largos", async ({
    page,
    baseURL,
  }, testInfo) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const ids = await open(page, baseURL!);
    await page.request.patch(`/api/v1/rutas/${ids[0]}`, {
      data: { nombre: "Recorrido".repeat(22) },
    });
    await sendToTrash(page, ids);
    await page.goto("/papelera");
    await expect(rows(page)).toHaveCount(3);
    await review(page, testInfo, "papelera");
    await page.setViewportSize({ width: 360, height: 740 });

    await tabTo(page, "li input[type=checkbox]");
    await page.keyboard.press("Space");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(rows(page)).toHaveCount(2);
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
    await tabTo(page, "li button + button");
    await page.keyboard.press("Enter");
    await tabTo(page, "dialog button[type=submit]");
    await page.keyboard.press("Enter");
    await expect(rows(page)).toHaveCount(1);
    await tabTo(page, "[role=group] button:last-child");
    await page.keyboard.press("Enter");
    await tabTo(page, "dialog button[type=submit]");
    await page.keyboard.press("Enter");
    await expect(main(page)).toContainText("La papelera está vacía.");
  });
});

test.describe("Restaurar desde la importación", () => {
  const file = (page: Page) => page.getByRole("list", { name: "Archivos" });
  const send = (page: Page, name: string, buffer: Buffer) =>
    page
      .getByLabel("Archivos JSON o GPX")
      .setInputFiles({ name, mimeType: "application/octet-stream", buffer });

  /** Una ruta de GPX en la papelera y la página de importación abierta. */
  async function deleted(page: Page, baseURL: string) {
    await open(page, baseURL, []);
    const ids = await upload(page, gpxFile());
    await sendToTrash(page, ids);
    await page.goto("/importar");
    return ids[0]!;
  }

  test("Ruta en la papelera: se indica, ofrece «Restaurar» y no enlaza con el detalle", async ({
    page,
    baseURL,
  }) => {
    await deleted(page, baseURL!);

    await send(page, "ruta.gpx", gpxFile());

    await expect(file(page)).toContainText("En la papelera");
    await expect(button(page, "Restaurar")).toBeVisible();
    await expect(page.getByRole("link", { name: "Ver la ruta" })).toHaveCount(0);
  });

  test("Restaurar una de la papelera: pasa a restaurada sin cambiar los demás", async ({
    page,
    baseURL,
  }) => {
    const id = await deleted(page, baseURL!);
    await page.getByLabel("Archivos JSON o GPX").setInputFiles([
      { name: "borrada.gpx", mimeType: "application/gpx+xml", buffer: gpxFile() },
      {
        name: "nueva.gpx",
        mimeType: "application/gpx+xml",
        buffer: gpxFile([{ segments: [line(61, 2, 1, 7200)] }]),
      },
    ]);
    await expect(file(page)).toContainText("Importada");

    await button(page, "Restaurar").click();

    await expect(file(page)).toContainText("Restaurada");
    await expect(file(page)).toContainText("Importada");
    await expect(file(page)).toContainText("118 m");
    await expect(page.getByRole("link", { name: "Ver la ruta" })).toHaveCount(2);
    await page.getByRole("link", { name: "Ver la ruta" }).first().click();
    await expect(page).toHaveURL(`${baseURL}/rutas/${id}`);
  });

  test("Aviso de la actualización: al restaurar con el JSON", async ({ page, baseURL }) => {
    await deleted(page, baseURL!);
    await send(page, "ruta.json", jsonFile());

    await button(page, "Restaurar").click();

    await expect(file(page)).toContainText("Restaurada");
    await expect(file(page)).toContainText("Ha reemplazado a la ruta que se importó desde GPX");
  });

  test("Fallo al restaurar: el motivo en ese resultado", async ({ page, baseURL }) => {
    const id = await deleted(page, baseURL!);
    await send(page, "ruta.gpx", gpxFile());
    await expect(file(page)).toContainText("En la papelera");
    await page.request.post("/api/v1/papelera/restaurar", { data: { rutas: [id] } });

    await button(page, "Restaurar").click();

    await expect(file(page).getByRole("alert")).toHaveText("La ruta ya no está en la papelera");
    await expect(file(page)).toContainText("En la papelera");
  });

  test("Resumen final: también cuántas están en la papelera y cuántas se restauran", async ({
    page,
    baseURL,
  }) => {
    await deleted(page, baseURL!);
    const summary = page.locator("main p[role=status]");

    await send(page, "ruta.gpx", gpxFile());

    await expect(summary).toContainText("0 rutas importadas");
    await expect(summary).toContainText("1 en la papelera");
    await button(page, "Restaurar").click();
    await expect(summary).toContainText("1 restaurada");
    await expect(summary).not.toContainText("en la papelera");
  });
});
