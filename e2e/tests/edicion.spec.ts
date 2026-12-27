import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures.ts";
import { card, edit, main, open, review, tabOnto } from "./organizar.ts";
import { tabTo } from "./rutas.ts";

const heading = (page: Page) => page.getByRole("heading", { level: 1 });
const form = (page: Page) => page.getByRole("form", { name: "Editar la ruta" });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const figure = (page: Page, term: string) => page.locator('dl[aria-label="Cifras"]').getByText(term);
const notice = /El GPX y el JSON incluyen las notas y las etiquetas/;

async function detail(page: Page, baseURL: string, data?: object) {
  const [id] = await open(page, baseURL);
  if (data) await edit(page, id!, data);
  await page.goto(`/rutas/${id}`);
  await expect(button(page, "Editar")).toBeVisible();
  return id!;
}

test.describe("Edición en la página", () => {
  test("Guardar los cambios: datos y cifras nuevos sin recargar, también en el historial", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!);
    await page.goto("/rutas");
    await card(page, "Senda").click();
    await expect(figure(page, "Ritmo medio")).toBeVisible();

    await button(page, "Editar").click();
    await form(page).getByLabel("Nombre").fill("Subida a Peñarroya");
    await form(page).getByLabel("Actividad").selectOption("bicicleta");
    await form(page).getByLabel("Notas").fill("Primera línea\n<b>segunda</b> 🌲");
    await form(page).getByLabel("Etiquetas", { exact: true }).fill("Monte");
    await button(page, "Guardar").click();

    await expect(form(page)).toHaveCount(0);
    await expect(button(page, "Editar")).toBeFocused();
    await expect(heading(page)).toHaveText("Subida a Peñarroya");
    await expect(figure(page, "Velocidad media")).toBeVisible();
    await expect(page.getByRole("region", { name: "Notas" })).toHaveText(
      "Primera línea\n<b>segunda</b> 🌲",
      { useInnerText: true },
    );
    await expect(main(page)).toContainText("Etiquetas: Monte");
    await page.getByRole("link", { name: "Volver al historial" }).click();
    await expect(card(page, "Subida a Peñarroya")).toContainText("Monte");
  });

  test("Cancelar: no se guarda nada y se ven los datos anteriores", async ({ page, baseURL }) => {
    await detail(page, baseURL!, { notas: "Las de antes" });

    await button(page, "Editar").click();
    await form(page).getByLabel("Nombre").fill("Otro nombre");
    await form(page).getByLabel("Notas").fill("Otras");
    await button(page, "Cancelar").click();

    await expect(heading(page)).toHaveText("Senda");
    await expect(main(page)).toContainText("Las de antes");
    await page.reload();
    await expect(heading(page)).toHaveText("Senda");
  });

  test("Fallo al guardar: se ve el motivo y se conserva lo escrito", async ({ page, baseURL }) => {
    await detail(page, baseURL!);
    await page.route(/\/api\/v1\/rutas\/\d+$/, (route) => route.abort(), { times: 1 });

    await button(page, "Editar").click();
    await form(page).getByLabel("Notas").fill("No perder");
    await button(page, "Guardar").click();

    await expect(form(page).getByRole("alert")).toContainText("No se puede conectar");
    await expect(form(page).getByLabel("Notas")).toHaveValue("No perder");
    await button(page, "Guardar").click();
    await expect(form(page)).toHaveCount(0);
    await expect(main(page)).toContainText("No perder");
  });

  test("Salir con cambios sin guardar: el navegador pide confirmación", async ({
    page,
    baseURL,
  }) => {
    await detail(page, baseURL!);
    await button(page, "Editar").click();
    await form(page).getByLabel("Notas").fill("A medias");
    const dialog = page.waitForEvent("dialog");

    const reload = page.evaluate(() => window.location.reload());

    const asked = await dialog;
    expect(asked.type()).toBe("beforeunload");
    await asked.dismiss();
    await reload.catch(() => undefined);
    await expect(form(page).getByLabel("Notas")).toHaveValue("A medias");
  });

  test("Edición accesible: con el teclado a 360 píxeles", async ({ page, baseURL }, testInfo) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await detail(page, baseURL!, {
      nombre: "Nombre muy largo ".repeat(10),
      notas: "Notas".repeat(100),
      etiquetas: ["e".repeat(40), "Monte"],
    });

    await tabOnto(page, button(page, "Editar"));
    await page.keyboard.press("Enter");
    await expect(form(page).getByLabel("Nombre")).toBeFocused();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("Corto");
    await tabTo(page, "select");
    await page.keyboard.press("b");
    await tabTo(page, "textarea");
    await page.keyboard.type(" y más");
    await tabTo(page, "input[list]");
    await page.keyboard.type("Nueva");
    await page.keyboard.press("Enter");
    await review(page, testInfo, "detalle-editando");
    await page.setViewportSize({ width: 360, height: 740 });
    await tabTo(page, "button[type=submit]");
    await page.keyboard.press("Enter");

    await expect(heading(page)).toHaveText("Corto");
    await expect(main(page)).toContainText("Bicicleta");
    await expect(main(page)).toContainText("Nueva");
    await page.keyboard.press("Enter");
    await tabOnto(page, button(page, "Cancelar"));
    await page.keyboard.press("Enter");
    await expect(form(page)).toHaveCount(0);
  });
});

test.describe("Aviso de los datos personales", () => {
  test("Ruta con notas: el aviso junto a las descargas", async ({ page, baseURL }) => {
    await detail(page, baseURL!, { notas: "Privadas" });

    await expect(page.getByRole("region", { name: "Descargas" })).toContainText(notice);
  });

  test("Ruta sin notas ni etiquetas: no se muestra el aviso", async ({ page, baseURL }) => {
    await detail(page, baseURL!);

    await expect(page.getByRole("region", { name: "Descargas" })).toBeVisible();
    await expect(page.getByText(notice)).toHaveCount(0);
  });
});
