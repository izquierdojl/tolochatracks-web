import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures.ts";
import { cards, edit, main, open, review } from "./organizar.ts";
import { tabTo } from "./rutas.ts";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const picker = (page: Page) => page.getByLabel("Etiquetas", { exact: true });
const chosen = (page: Page) => page.getByRole("list", { name: "Etiquetas: elegidas" });
const rows = (page: Page) => main(page).getByRole("listitem");
const dialog = (page: Page) => page.getByRole("dialog");

/** «Pirineos» en dos rutas y «Pirineo» en una. */
async function tagged(page: Page, baseURL: string, path = "/etiquetas") {
  const ids = await open(page, baseURL);
  await edit(page, ids[0]!, { etiquetas: ["Pirineos"] });
  await edit(page, ids[1]!, { etiquetas: ["Pirineos"] });
  await edit(page, ids[2]!, { etiquetas: ["Pirineo"] });
  await page.goto(path);
  return ids;
}

test.describe("Elegir etiquetas en la web", () => {
  test("Sugerencias: «pir» ofrece «Pirineos» y se elige con el teclado", async ({
    page,
    baseURL,
  }) => {
    const ids = await tagged(page, baseURL!);
    await edit(page, ids[2]!, { etiquetas: [] });
    await page.goto(`/rutas/${ids[2]}`);
    await button(page, "Editar").click();

    await tabTo(page, "input[list]");
    await page.keyboard.type("pir");
    const list = await picker(page).getAttribute("list");
    await expect(page.locator(`datalist[id="${list}"] option[value="Pirineos"]`)).toHaveCount(1);
    // El desplegable de sugerencias es del navegador: se completa a mano.
    await page.keyboard.type("ineos");
    await page.keyboard.press("Enter");

    await expect(chosen(page)).toContainText("Pirineos");
    await expect(picker(page)).toHaveValue("");
    await expect(picker(page)).toBeFocused();
  });

  test("Quitar una elegida: desaparece, se anuncia y el foco no se pierde", async ({
    page,
    baseURL,
  }) => {
    const [id] = await open(page, baseURL!);
    await edit(page, id!, { etiquetas: ["Monte", "Verano"] });
    await page.goto(`/rutas/${id}`);
    await button(page, "Editar").click();

    await button(page, "Quitar Monte").focus();
    await page.keyboard.press("Enter");

    await expect(chosen(page).getByRole("listitem")).toHaveText([/^Verano/]);
    await expect(page.getByRole("status").filter({ hasText: "Quitada: Monte" })).toHaveCount(1);
    await expect(button(page, "Quitar Verano")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(picker(page)).toBeFocused();
  });
});

test.describe("Página de etiquetas", () => {
  test("Unir desde la página: avisa y solo ocurre si se confirma", async ({ page, baseURL }) => {
    await tagged(page, baseURL!);
    await expect(rows(page)).toHaveCount(2);

    await button(page, "Renombrar Pirineo").click();
    await dialog(page).getByLabel("Nombre").fill("pirineos");
    await button(page, "Guardar").click();
    await expect(dialog(page).getByRole("alert")).toContainText("se unirán");
    await button(page, "Cancelar").click();
    await expect(rows(page)).toHaveCount(2);

    await button(page, "Renombrar Pirineo").click();
    await dialog(page).getByLabel("Nombre").fill("pirineos");
    await button(page, "Guardar").click();
    await button(page, "Unir").click();

    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page)).toContainText("Pirineos");
    await expect(rows(page)).toContainText("3 rutas");
    await expect(main(page)).toContainText("Etiquetas unidas.");
  });

  test("Eliminar desde la página: indica a cuántas afecta y pide confirmación", async ({
    page,
    baseURL,
  }) => {
    await tagged(page, baseURL!);

    await button(page, "Eliminar Pirineos").click();
    await expect(dialog(page)).toContainText("Afecta a 2 rutas. Las rutas no se borran");
    await button(page, "Cancelar").click();
    await expect(rows(page)).toHaveCount(2);
    await button(page, "Eliminar Pirineos").click();
    await button(page, "Eliminar").click();

    await expect(rows(page)).toHaveCount(1);
    await expect(main(page)).toContainText("Etiqueta eliminada.");
    await page.getByRole("link", { name: "Volver al historial" }).click();
    await expect(cards(page)).toHaveCount(3);
  });

  test("Ver sus rutas: el historial filtrado por ella", async ({ page, baseURL }) => {
    await tagged(page, baseURL!);

    await page.getByRole("link", { name: "Pirineos", exact: true }).click();

    await expect(page).toHaveURL(/\/rutas\?etiqueta=\d+$/);
    await expect(cards(page)).toHaveCount(2);
  });

  test("Sin etiquetas: explica cómo crear la primera", async ({ page, baseURL }) => {
    await open(page, baseURL!, []);
    await page.goto("/etiquetas");

    await expect(main(page)).toContainText("Todavía no tienes etiquetas. Crea la primera");
  });

  test("Fallo al cargar las etiquetas: error con «Reintentar»", async ({ page, baseURL }) => {
    await open(page, baseURL!, []);
    await page.route("**/api/v1/etiquetas", (route) => route.abort(), { times: 1 });

    await page.goto("/etiquetas");

    await expect(page.getByRole("alert")).toContainText("No se puede conectar con el servicio");
    await button(page, "Reintentar").click();
    await expect(main(page)).toContainText("Todavía no tienes etiquetas");
  });

  test("Etiquetas en el móvil: con el teclado y nombres de 40 caracteres", async ({
    page,
    baseURL,
  }, testInfo) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const [first, second] = await open(page, baseURL!);
    await edit(page, first!, { etiquetas: ["a".repeat(40)] });
    await edit(page, second!, { etiquetas: ["b".repeat(40)] });
    await page.goto("/etiquetas");
    await expect(rows(page)).toHaveCount(2);
    await review(page, testInfo, "etiquetas");
    await page.setViewportSize({ width: 360, height: 740 });

    // Renombrar, unir y eliminar.
    await tabTo(page, "li button");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Control+a");
    await page.keyboard.type("b".repeat(40));
    await page.keyboard.press("Enter");
    await expect(dialog(page).getByRole("alert")).toContainText("se unirán");
    await page.keyboard.press("Enter");
    await expect(rows(page)).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
    await tabTo(page, "li button + button");
    await page.keyboard.press("Enter");
    await tabTo(page, "dialog button[type=submit]");
    await page.keyboard.press("Enter");
    await expect(rows(page)).toHaveCount(0);
  });
});
