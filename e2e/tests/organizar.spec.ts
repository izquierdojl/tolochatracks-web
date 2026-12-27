import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures.ts";
import { card, cards, edit, main, open, review } from "./organizar.ts";
import { at, tabTo, track } from "./rutas.ts";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const search = (page: Page) => page.getByLabel("Buscar en nombre y notas");
const totals = (page: Page) => page.locator('dl[aria-label="Totales"]');
const selection = (page: Page) =>
  page.getByRole("group", { name: "Selección" });
const boxes = (page: Page) => main(page).locator("li input[type=checkbox]");
const box = (page: Page, name: string) =>
  page.getByRole("checkbox", { name: new RegExp(name) });
const dialog = (page: Page) => page.getByRole("dialog");
const filter = (page: Page) =>
  page.locator("summary", { hasText: "Etiquetas" });
const option = (page: Page, name: string) =>
  page.getByRole("group", { name: "Filtrar por etiquetas" }).getByLabel(name);

const many = (count: number) =>
  Array.from({ length: count }, (_, i) => track(i * 3600));

async function history(
  page: Page,
  baseURL: string,
  tracks?: ReturnType<typeof many>,
) {
  const ids = await open(page, baseURL, tracks);
  await page.goto("/rutas");
  await expect(cards(page).first()).toBeVisible();
  return ids;
}

/** «Senda» con «Pirineos» y «Nieve»; «Pinar» con «Pirineos». */
async function tagged(page: Page, baseURL: string) {
  const ids = await open(page, baseURL);
  await edit(page, ids[0]!, { etiquetas: ["Pirineos", "Nieve"] });
  await edit(page, ids[1]!, { etiquetas: ["Pirineos"] });
  await page.goto("/rutas");
  await expect(cards(page)).toHaveCount(3);
  return ids;
}

test.describe("Filtros en la página con texto y etiquetas", () => {
  test("Buscar mientras se escribe: al parar, sin perder el foco y anunciando cuántas", async ({
    page,
    baseURL,
  }) => {
    await history(page, baseURL!);
    const announced = (text: string) =>
      main(page)
        .getByRole("status")
        .filter({ hasText: new RegExp(`^${text}$`) });

    await search(page).pressSequentially("umbria", { delay: 30 });

    await expect(cards(page)).toHaveCount(1);
    await expect(search(page)).toBeFocused();
    await expect(announced("1 ruta")).toHaveCount(1);
    await expect(page).toHaveURL(/texto=umbria/);
    await page.reload();
    await expect(search(page)).toHaveValue("umbria");
    await expect(cards(page)).toHaveCount(1);
    await search(page).fill("nada de esto");
    await button(page, "Quitar filtros").click();
    await expect(search(page)).toHaveValue("");
    await expect(cards(page)).toHaveCount(3);
  });

  test("Buscar mientras se escribe: no pierde letras si la dirección se actualiza tarde", async ({
    page,
    baseURL,
  }) => {
    await history(page, baseURL!);
    await expect(cards(page)).toHaveCount(3);
    // Justo al cambiar la dirección a «um», antes de que la página se repinte,
    // se teclea otra letra; y otra más cuando ya se ha repintado.
    await page.evaluate(() => {
      const input = document.querySelector<HTMLInputElement>(
        'input[type="search"]',
      )!;
      const setValue = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!;
      const type = (letter: string) => {
        setValue.call(input, input.value + letter);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      };
      const replace = window.history.replaceState.bind(window.history);
      let typed = false;
      window.history.replaceState = (...args) => {
        replace(...args);
        if (typed || !String(args[2]).endsWith("texto=um")) return;
        typed = true;
        queueMicrotask(() => type("b"));
        setTimeout(() => type("r"), 100);
      };
    });

    await search(page).fill("um");

    await expect(page).toHaveURL(/texto=um[a-z]+$/);
    await expect(search(page)).toHaveValue("umbr");
    await expect(page).toHaveURL(/texto=umbr$/);
  });

  test("Filtrar por etiquetas en la página: elegir dos y quitar una, también al recargar", async ({
    page,
    baseURL,
  }) => {
    await tagged(page, baseURL!);
    const applied = async (count: number) => {
      await expect(cards(page)).toHaveCount(count);
      await expect(totals(page)).toContainText(`Rutas${count}`);
    };

    await filter(page).click();
    await option(page, "Pirineos").check();
    await applied(2);
    await option(page, "Nieve").check();
    await applied(1);
    expect(new URL(page.url()).searchParams.getAll("etiqueta")).toHaveLength(2);
    await page.reload();
    await applied(1);
    await button(page, "Quitar filtro Nieve").click();
    await applied(2);
    expect(new URL(page.url()).searchParams.getAll("etiqueta")).toHaveLength(1);
    await page.reload();
    await applied(2);
  });

  test("Dirección manipulada: una etiqueta no válida o que no existe se ignora", async ({
    page,
    baseURL,
  }) => {
    await history(page, baseURL!);

    await page.goto("/rutas?etiqueta=999999&etiqueta=x");

    await expect(cards(page)).toHaveCount(3);
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  test("Filtros del calendario: se mantienen la actividad, el texto y las etiquetas", async ({
    page,
    baseURL,
  }) => {
    await tagged(page, baseURL!);
    await filter(page).click();
    await option(page, "Nieve").check();
    await search(page).fill("senda");
    await page.getByLabel("Actividad").selectOption("senderismo");
    await page.getByLabel("Desde").fill("2027-01-01");
    await expect(main(page)).toContainText("Ninguna ruta cumple el filtro.");

    await page.getByRole("link", { name: "Calendario" }).click();

    await expect(search(page)).toHaveValue("senda");
    await expect(button(page, "Quitar filtro Nieve")).toBeVisible();
    await expect(
      page.locator('dl[aria-label="Totales del mes"]'),
    ).toContainText("Rutas1");
    await page.getByRole("link", { name: "Lista" }).click();
    await expect(page.getByLabel("Desde")).toHaveValue("2027-01-01");
  });
});

test.describe("Selección de varias rutas", () => {
  test("Seleccionar todas: las 25 cargadas de 60, y se indica cuántas son", async ({
    page,
    baseURL,
  }) => {
    await history(page, baseURL!, many(60));

    await button(page, "Seleccionar").click();
    await button(page, "Seleccionar todas").click();

    await expect(selection(page)).toContainText("25 rutas seleccionadas");
    await expect(boxes(page).and(page.locator(":checked"))).toHaveCount(25);
    await page.getByRole("link", { name: "Calendario" }).click();
    await expect(button(page, "Seleccionar")).toHaveCount(0);
  });

  test("Máximo de la selección: las 100 primeras de 125 y se explica", async ({
    page,
    baseURL,
  }) => {
    await history(page, baseURL!, many(125));
    for (const count of [50, 75, 100, 125]) {
      await button(page, "Cargar más").click();
      await expect(cards(page)).toHaveCount(count);
    }

    await button(page, "Seleccionar").click();
    await button(page, "Seleccionar todas").click();

    await expect(selection(page)).toContainText("100 rutas seleccionadas");
    await expect(selection(page)).toContainText(
      "El máximo es de 100 rutas a la vez",
    );
    await expect(boxes(page).nth(99)).toBeChecked();
    await expect(boxes(page).nth(100)).not.toBeChecked();
    await boxes(page).nth(100).click();
    await expect(boxes(page).nth(100)).not.toBeChecked();
  });

  test("Cambiar los filtros: la selección se vacía y se anuncia", async ({
    page,
    baseURL,
  }) => {
    await history(page, baseURL!);
    await button(page, "Seleccionar").click();
    await box(page, "Senda").check();

    await search(page).fill("senda");

    await expect(selection(page)).toContainText("0 rutas seleccionadas");
    await expect(
      page
        .getByRole("status")
        .filter({ hasText: "se ha vaciado la selección" }),
    ).toHaveCount(1);
    await expect(box(page, "Senda")).not.toBeChecked();
  });

  test("Etiquetar la selección: se ve en ambas sin perder las páginas cargadas", async ({
    page,
    baseURL,
  }) => {
    const ids = await open(page, baseURL!, many(30));
    await edit(page, ids[29]!, { etiquetas: ["Pendiente"] });
    await page.goto("/rutas");
    await button(page, "Cargar más").click();
    await expect(cards(page)).toHaveCount(30);
    await button(page, "Seleccionar").click();
    await boxes(page).first().check();
    await boxes(page).last().check();

    await button(page, "Etiquetar").click();
    await dialog(page).getByLabel("Añadir etiquetas").fill("Pirineos");
    await dialog(page).getByLabel("Pendiente").check();
    await button(page, "Aplicar").click();

    await expect(dialog(page)).toHaveCount(0);
    await expect(button(page, "Etiquetar")).toBeFocused();
    const items = main(page).locator("li label");
    await expect(items).toHaveCount(30);
    await expect(items.first()).toContainText("Pirineos");
    await expect(items.last()).toContainText("Pirineos");
    await expect(main(page).locator("li").getByText("Pendiente")).toHaveCount(
      0,
    );
    await expect(selection(page)).toContainText("0 rutas seleccionadas");
  });

  test("Fallo de una acción: se ve el motivo, nada cambia y la selección se conserva", async ({
    page,
    baseURL,
  }) => {
    const ids = await history(page, baseURL!);
    await button(page, "Seleccionar").click();
    await box(page, "Senda").check();
    await box(page, "Pinar").check();
    // Otra pestaña la borra mientras tanto.
    await page.request.post("/api/v1/rutas/papelera", {
      data: { rutas: [ids[0]] },
    });

    await button(page, "Etiquetar").click();
    await dialog(page).getByLabel("Añadir etiquetas").fill("Nueva");
    await button(page, "Aplicar").click();

    await expect(dialog(page).getByRole("alert")).toContainText(
      "ya no está disponible",
    );
    await button(page, "Cancelar").click();
    await expect(box(page, "Senda")).toBeChecked();
    await expect(box(page, "Pinar")).toBeChecked();
    const tags = await (await page.request.get("/api/v1/etiquetas")).json();
    expect(tags.etiquetas).toEqual([]);
  });

  test("Selección accesible: con el teclado a 360 píxeles", async ({
    page,
    baseURL,
  }, testInfo) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await history(page, baseURL!, [
      track(at("2026-05-02T08:00:00Z"), "hiking", "Recorrido".repeat(20)),
      track(at("2026-05-01T08:00:00Z"), "hiking", "Pinar"),
    ]);

    await tabTo(page, "main fieldset ~ button, main dl ~ button");
    await page.keyboard.press("Enter");
    await tabTo(page, "li input[type=checkbox]");
    await page.keyboard.press("Space");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Space");
    await expect(box(page, "Pinar")).toBeChecked();
    await expect(box(page, "RecorridoRecorrido")).toBeChecked();
    await review(page, testInfo, "historial-seleccion");
    await page.setViewportSize({ width: 360, height: 740 });
    await button(page, "Etiquetar").focus();
    await page.keyboard.press("Enter");
    await dialog(page).getByLabel("Añadir etiquetas").focus();
    await page.keyboard.type("Monte");
    await page.keyboard.press("Enter");
    await tabTo(page, "dialog button[type=submit]");
    await page.keyboard.press("Enter");
    await expect(dialog(page)).toHaveCount(0);
    await expect(button(page, "Etiquetar")).toBeFocused();
    await tabTo(page, "[role=group] button:last-child");
    await page.keyboard.press("Enter");
    await expect(boxes(page)).toHaveCount(0);
    await expect(card(page, "Pinar")).toContainText("Monte");
  });
});

test.describe("Acceso a etiquetas y papelera", () => {
  test("Del historial a etiquetas y papelera: también sin rutas, y de vuelta", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!, []);
    await page.goto("/rutas");

    for (const name of ["Etiquetas", "Papelera"]) {
      await main(page).getByRole("link", { name, exact: true }).click();
      await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
      await page.getByRole("link", { name: "Volver al historial" }).click();
      await expect(page).toHaveURL(/\/rutas$/);
    }
  });
});
