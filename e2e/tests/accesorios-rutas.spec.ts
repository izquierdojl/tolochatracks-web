import type { Page } from "@playwright/test";
import { gpxFile } from "../../apps/api/test/fixtures/tracks.ts";
import { expect, test } from "./fixtures.ts";
import { card, cards, main, open, review } from "./organizar.ts";
import { at, newPerson, track, uploadTracks } from "./rutas.ts";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const dialog = (page: Page) => page.getByRole("dialog");
const nav = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name });

async function apiAccessory(
  page: Page,
  data: Record<string, unknown> = {},
): Promise<{ id: number; modelo: string }> {
  const response = await page.request.post("/api/v1/accesorios", {
    data: {
      modelo: "Zapatillas",
      precioCentimos: 12000,
      adquirido: "2026-01-01",
      ...data,
    },
  });
  expect(response.status()).toBe(201);
  return response.json();
}

const usageValue = (page: Page, term: string) =>
  main(page)
    .locator('dl[aria-label="Cifras de uso"] > div')
    .filter({ hasText: term })
    .locator("dd");

test.describe("Accesorios en el detalle", () => {
  test("Ver y cambiar los accesorios: se ve sin recargar y cambian las cifras", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    const shoes = await apiAccessory(page, { modelo: "Zapatillas" });
    const poles = await apiAccessory(page, { modelo: "Bastones" });
    const [routeId] = await uploadTracks(page, [
      track(at("2026-05-01T08:00:00Z"), "running", "Senda"),
    ]);
    await page.request.patch(`/api/v1/rutas/${routeId}`, {
      data: { accesorios: [shoes.id] },
    });
    await page.goto(`/rutas/${routeId}`);
    const region = main(page).getByRole("region", { name: "Accesorios" });
    await expect(region.getByRole("link", { name: "Zapatillas" })).toBeVisible();

    await page.evaluate(() => Object.assign(window, { sinRecargar: true }));
    await button(page, "Editar").click();
    const form = page.getByRole("form", { name: "Editar la ruta" });
    await form.getByRole("checkbox", { name: "Zapatillas" }).uncheck();
    await form.getByRole("checkbox", { name: "Bastones" }).check();
    await button(page, "Guardar").click();

    await expect(form).toHaveCount(0);
    await expect(region.getByRole("link", { name: "Bastones" })).toBeVisible();
    await expect(region.getByRole("link", { name: "Zapatillas" })).toHaveCount(0);
    expect(await page.evaluate(() => "sinRecargar" in window)).toBe(true);

    await page.goto(`/accesorios/${shoes.id}`);
    await expect(usageValue(page, "Salidas")).toHaveText("0");
    await page.goto(`/accesorios/${poles.id}`);
    await expect(usageValue(page, "Salidas")).toHaveText("1");
  });

  test("Aviso al cambiar la actividad: indica qué se quita y qué se añade antes de guardar", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    const boots = await apiAccessory(page, {
      modelo: "Botas",
      tipo: "Botas",
      actividades: ["caminar"],
    });
    const shoes = await apiAccessory(page, {
      modelo: "Zapatillas",
      tipo: "Zapatillas",
      actividades: ["correr"],
    });
    const watch = await apiAccessory(page, { modelo: "Reloj" });
    const [routeId] = await uploadTracks(page, [
      track(at("2026-05-01T08:00:00Z"), "walking", "Senda"),
    ]);
    await page.request.patch(`/api/v1/rutas/${routeId}`, {
      data: { accesorios: [boots.id, watch.id] },
    });
    await page.goto(`/rutas/${routeId}`);
    await button(page, "Editar").click();
    const form = page.getByRole("form", { name: "Editar la ruta" });
    await expect(form.getByRole("checkbox", { name: /Botas/ })).toBeVisible();

    await form.getByLabel("Actividad").selectOption("correr");

    const notice = form.getByRole("status").filter({ hasText: "Se quitan: Botas" });
    await expect(notice).toBeVisible();
    await expect(notice).toContainText("Se quitan: Botas");
    await expect(notice).toContainText("Se añaden: Zapatillas");
    await expect(form.getByRole("checkbox", { name: /Botas/ })).not.toBeChecked();
    await expect(form.getByRole("checkbox", { name: /Zapatillas/ })).toBeChecked();
    await expect(form.getByRole("checkbox", { name: /Reloj/ })).toBeChecked();
    expect(shoes.id).not.toBe(watch.id);
  });

  test("Aviso al cambiar la actividad: dos cambios seguidos comparan con la selección inicial", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    await apiAccessory(page, { modelo: "Botas", tipo: "Botas", actividades: ["caminar"] });
    await apiAccessory(page, { modelo: "Zapas", tipo: "Zapas", actividades: ["correr"] });
    await apiAccessory(page, {
      modelo: "Bastones",
      tipo: "Bastones",
      actividades: ["senderismo"],
    });
    const [routeId] = await uploadTracks(page, [
      track(at("2026-05-01T08:00:00Z"), "walking", "Senda"),
    ]);
    await page.goto(`/rutas/${routeId}`);
    await button(page, "Editar").click();
    const form = page.getByRole("form", { name: "Editar la ruta" });
    await expect(form.getByRole("checkbox", { name: /Botas/ })).toBeChecked();
    const notice = form.locator('fieldset p[role="status"]');

    await form.getByLabel("Actividad").selectOption("correr");
    await expect(notice).toHaveText("Se quitan: Botas. Se añaden: Zapas.");

    await form.getByLabel("Actividad").selectOption("senderismo");
    await expect(notice).toHaveText("Se quitan: Botas. Se añaden: Bastones.");
    await expect(notice).not.toContainText("Zapas");

    await form.getByRole("checkbox", { name: /Botas/ }).check();
    await expect(notice).toHaveCount(0);
  });

  test("Aviso al cambiar la actividad: volver a la inicial con la lista tocada muestra la diferencia real", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    const boots = await apiAccessory(page, {
      modelo: "Botas",
      tipo: "Botas",
      actividades: ["caminar"],
    });
    await apiAccessory(page, { modelo: "Zapas", tipo: "Zapas", actividades: ["correr"] });
    await apiAccessory(page, { modelo: "Reloj" });
    const [routeId] = await uploadTracks(page, [
      track(at("2026-05-01T08:00:00Z"), "walking", "Senda"),
    ]);
    await page.request.patch(`/api/v1/accesorios/${boots.id}`, {
      data: { actividades: [] },
    });
    await page.goto(`/rutas/${routeId}`);
    await button(page, "Editar").click();
    const form = page.getByRole("form", { name: "Editar la ruta" });
    await expect(form.getByRole("checkbox", { name: /Botas/ })).toBeChecked();
    await form.getByRole("checkbox", { name: /Reloj/ }).check();

    await form.getByLabel("Actividad").selectOption("correr");
    await form.getByLabel("Actividad").selectOption("caminar");

    const notice = form.locator('fieldset p[role="status"]');
    await expect(notice).toHaveText("Se quitan: Botas. Se añaden: Reloj.");
    await expect(notice).not.toContainText("Zapas");
  });

  test("Aviso al cambiar la actividad: sin diferencia con la inicial no hay aviso", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    await apiAccessory(page, { modelo: "Botas", tipo: "Botas", actividades: ["caminar"] });
    await apiAccessory(page, { modelo: "Zapas", tipo: "Zapas", actividades: ["correr"] });
    await apiAccessory(page, { modelo: "Reloj" });
    const [routeId] = await uploadTracks(page, [
      track(at("2026-05-01T08:00:00Z"), "walking", "Senda"),
    ]);
    await page.goto(`/rutas/${routeId}`);
    await button(page, "Editar").click();
    const form = page.getByRole("form", { name: "Editar la ruta" });
    const notice = form.locator('fieldset p[role="status"]');
    await expect(form.getByRole("checkbox", { name: /Botas/ })).toBeChecked();
    await form.getByRole("checkbox", { name: /Reloj/ }).check();
    await form.getByRole("checkbox", { name: /Reloj/ }).uncheck();

    await form.getByLabel("Actividad").selectOption("correr");
    await expect(notice).toHaveText("Se quitan: Botas. Se añaden: Zapas.");
    await form.getByLabel("Actividad").selectOption("caminar");
    await expect(notice).toHaveCount(0);
  });

  test("Aviso al cambiar la actividad: volver a la inicial sin tocar la lista recupera la selección inicial", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    const first = await apiAccessory(page, {
      modelo: "Primera",
      tipo: "Zapatillas",
      actividades: ["correr"],
    });
    const [routeId] = await uploadTracks(page, [
      track(at("2026-05-01T08:00:00Z"), "running", "Senda"),
    ]);
    await page.request.patch(`/api/v1/accesorios/${first.id}`, {
      data: { actividades: [] },
    });
    await apiAccessory(page, {
      modelo: "Segunda",
      tipo: "Zapatillas",
      actividades: ["correr"],
    });
    await page.goto(`/rutas/${routeId}`);
    await expect(
      main(page).getByRole("region", { name: "Accesorios" }).getByRole("link", {
        name: "Primera",
      }),
    ).toBeVisible();
    await button(page, "Editar").click();
    const form = page.getByRole("form", { name: "Editar la ruta" });
    await expect(form.getByRole("checkbox", { name: /Primera/ })).toBeChecked();
    await expect(form.getByRole("checkbox", { name: /Segunda/ })).not.toBeChecked();

    await form.getByLabel("Actividad").selectOption("caminar");
    await expect(form.getByRole("status").filter({ hasText: "Se quitan: Primera" })).toBeVisible();
    await form.getByLabel("Actividad").selectOption("correr");

    await expect(form.getByRole("checkbox", { name: /Primera/ })).toBeChecked();
    await expect(form.getByRole("checkbox", { name: /Segunda/ })).not.toBeChecked();
    await form.getByLabel("Nombre").fill("Senda renombrada");
    await form.getByRole("button", { name: "Guardar" }).click();
    await expect(form).toHaveCount(0);
    const stats = await (
      await page.request.get(`/api/v1/rutas/${routeId}/estadisticas`)
    ).json();
    expect(stats.ruta.accesorios).toEqual([
      { id: first.id, modelo: "Primera", automatico: true },
    ]);
    await expect(
      main(page).getByRole("region", { name: "Accesorios" }).getByRole("link", {
        name: "Primera",
      }),
    ).toBeVisible();
  });

  test("Ruta sin accesorios: se indica y, sin accesorios en la cuenta, enlaza con la página", async ({
    page,
    baseURL,
    newContext,
  }) => {
    await newPerson(page, baseURL!);
    await apiAccessory(page, { modelo: "Zapatillas" });
    const [routeId] = await uploadTracks(page, [
      track(at("2026-05-01T08:00:00Z"), "running", "Senda"),
    ]);
    await page.goto(`/rutas/${routeId}`);
    await expect(main(page).getByRole("region", { name: "Accesorios" })).toContainText(
      "Esta ruta no tiene accesorios.",
    );
    await button(page, "Editar").click();
    const form = page.getByRole("form", { name: "Editar la ruta" });
    await expect(form.getByRole("checkbox", { name: "Zapatillas" })).not.toBeChecked();
    await form.getByRole("button", { name: "Cancelar" }).click();

    const secondContext = await newContext();
    const second = await secondContext.newPage();
    await newPerson(second, baseURL!);
    const [emptyRoute] = await uploadTracks(second, [
      track(at("2026-05-01T08:00:00Z"), "running", "Senda"),
    ]);
    await second.goto(`/rutas/${emptyRoute}`);
    await expect(main(second).getByRole("region", { name: "Accesorios" })).toContainText(
      "Esta ruta no tiene accesorios.",
    );
    await button(second, "Editar").click();
    const emptyForm = second.getByRole("form", { name: "Editar la ruta" });
    await expect(emptyForm).toContainText("No tienes accesorios.");
    await expect(emptyForm.getByRole("link", { name: "Ir a Accesorios" })).toHaveAttribute(
      "href",
      "/accesorios",
    );
  });
});

test.describe("Accesorios desde el historial", () => {
  test("Cambiar los accesorios de la selección: en la lista y en las tarjetas", async ({
    page,
    baseURL,
  }) => {
    const ids = await open(page, baseURL!);
    const shoes = await apiAccessory(page, { modelo: "Zapatillas" });
    const poles = await apiAccessory(page, { modelo: "Bastones" });
    await page.request.patch(`/api/v1/rutas/${ids[0]}`, {
      data: { accesorios: [shoes.id] },
    });
    await page.goto("/rutas");
    await button(page, "Seleccionar").click();
    await button(page, "Seleccionar todas").click();
    await button(page, "Accesorios").click();
    const accessoryDialog = dialog(page);
    const addGroup = accessoryDialog.getByRole("group", { name: "Añadir accesorios" });
    const removeGroup = accessoryDialog.getByRole("group", { name: "Quitar accesorios" });
    const addShoes = addGroup.getByRole("checkbox", { name: "Zapatillas" });
    const removeShoes = removeGroup.getByRole("checkbox", { name: "Zapatillas" });
    await addShoes.check();
    await expect(removeShoes).toBeDisabled();
    await expect(removeShoes).not.toBeChecked();
    await addShoes.uncheck();
    await expect(removeShoes).toBeEnabled();
    await removeShoes.check();
    await expect(addShoes).toBeDisabled();
    await removeShoes.uncheck();
    await expect(addShoes).toBeEnabled();

    await accessoryDialog.getByRole("checkbox", { name: "Bastones" }).check();
    await removeShoes.check();
    await accessoryDialog.getByRole("button", { name: "Aplicar" }).click();

    await expect(dialog(page)).toHaveCount(0);
    await expect(
      page.getByRole("status").filter({ hasText: "Accesorios actualizados en 3 rutas." }),
    ).toHaveCount(1);
    await button(page, "Salir de la selección").click();
    await expect(main(page).getByText("Bastones")).toHaveCount(3);
    await expect(main(page).getByText("Zapatillas", { exact: true })).toHaveCount(0);

    await page.getByRole("link", { name: "Tarjetas" }).click();
    await expect(cards(page)).toHaveCount(3);
    await expect(main(page).getByText("Bastones")).toHaveCount(3);
    await expect(main(page).getByText("Zapatillas", { exact: true })).toHaveCount(0);

    // El cambio también se puede hacer desde las tarjetas.
    await button(page, "Seleccionar").click();
    await button(page, "Seleccionar todas").click();
    await button(page, "Accesorios").click();
    const cardsDialog = dialog(page);
    await cardsDialog
      .getByRole("group", { name: "Quitar accesorios" })
      .getByRole("checkbox", { name: "Bastones" })
      .check();
    await cardsDialog.getByRole("button", { name: "Aplicar" }).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(
      page.getByRole("status").filter({ hasText: "Accesorios actualizados en 3 rutas." }),
    ).toHaveCount(1);
    await button(page, "Salir de la selección").click();
    await expect(cards(page)).toHaveCount(3);
    await expect(main(page).getByText("Bastones")).toHaveCount(0);
    expect(poles.id).not.toBe(shoes.id);
  });

  test("Fallo en el lote desde la web: muestra el motivo y conserva la selección", async ({
    page,
    baseURL,
  }) => {
    const ids = await open(page, baseURL!);
    const accessory = await apiAccessory(page, { modelo: "Zapatillas" });
    await page.goto("/rutas");
    await button(page, "Seleccionar").click();
    await page.getByRole("checkbox", { name: /Senda/ }).check();
    await page.getByRole("checkbox", { name: /Pinar/ }).check();
    await page.request.post("/api/v1/rutas/papelera", { data: { rutas: [ids[0]] } });

    await button(page, "Accesorios").click();
    await dialog(page).getByRole("checkbox", { name: "Zapatillas" }).check();
    await dialog(page).getByRole("button", { name: "Aplicar" }).click();

    await expect(dialog(page).getByRole("alert")).toContainText("ya no está disponible");
    await dialog(page).getByRole("button", { name: "Cancelar" }).click();
    await expect(page.getByRole("checkbox", { name: /Senda/ })).toBeChecked();
    await expect(page.getByRole("checkbox", { name: /Pinar/ })).toBeChecked();
    const stats = await (
      await page.request.get(`/api/v1/rutas/${ids[1]}/estadisticas`)
    ).json();
    expect(stats.ruta.accesorios).toEqual([]);
    expect(accessory.id).toBeGreaterThan(0);
  });
});

test.describe("Rutas anteriores en la web", () => {
  test("Confirmar las rutas anteriores: el número se actualiza, se anuncia y cambian las cifras", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    await uploadTracks(page, [
      track(at("2026-05-02T08:00:00Z"), "hiking", "Senda"),
      track(at("2026-05-01T08:00:00Z"), "hiking", "Pinar"),
      track(at("2026-04-30T08:00:00Z"), "hiking", "Umbría"),
    ]);
    const accessory = await apiAccessory(page, {
      modelo: "Bastones",
      actividades: ["senderismo"],
      adquirido: "2026-05-01",
    });
    await page.goto(`/accesorios/${accessory.id}`);
    await expect(usageValue(page, "Salidas")).toHaveText("0");

    await button(page, "Añadir a rutas anteriores").click();
    const previous = dialog(page);
    await expect(previous.getByLabel("Desde")).toHaveValue("2026-05-01");
    await expect(previous.getByRole("status")).toHaveText("Se añadirá a 2 rutas.");
    await previous.getByLabel("Desde").fill("2026-04-30");
    await expect(previous.getByRole("status")).toHaveText("Se añadirá a 3 rutas.");
    await previous.getByRole("button", { name: "Confirmar y añadir" }).click();

    await expect(dialog(page)).toHaveCount(0);
    await expect(
      page.getByRole("status").filter({ hasText: "Se han añadido a 3 rutas." }),
    ).toHaveCount(1);
    await expect(usageValue(page, "Salidas")).toHaveText("3");
  });

  test("Ninguna ruta anterior: lo indica y no deja confirmar", async ({ page, baseURL }) => {
    await newPerson(page, baseURL!);
    await uploadTracks(page, [track(at("2026-05-01T08:00:00Z"), "hiking", "Senda")]);
    const accessory = await apiAccessory(page, {
      modelo: "Bastones",
      actividades: ["senderismo"],
      adquirido: "2026-05-01",
    });
    await page.goto(`/accesorios/${accessory.id}`);
    await button(page, "Añadir a rutas anteriores").click();
    const previous = dialog(page);
    await previous.getByLabel("Desde").fill("2027-01-01");
    await expect(previous.getByRole("status")).toHaveText("Ninguna ruta cumple lo elegido.");
    await expect(
      previous.getByRole("button", { name: "Confirmar y añadir" }),
    ).toBeDisabled();

    await previous.getByLabel("Senderismo").uncheck();
    await expect(previous.getByRole("status")).toHaveText("Elige al menos una actividad.");
    await expect(
      previous.getByRole("button", { name: "Confirmar y añadir" }),
    ).toBeDisabled();
  });
});

test.describe("Registro de accesorios en la web", () => {
  test("Filtrar por accesorios: solo esas entradas, con su frase en español", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    const accessory = await apiAccessory(page, { modelo: "Zapatillas", precioCentimos: 12000 });
    await page.request.patch(`/api/v1/accesorios/${accessory.id}`, {
      data: { precioCentimos: 13500 },
    });
    await page.goto("/registro");
    await page.getByLabel("Tipo").selectOption("accesorio");
    await expect(page).toHaveURL(/tipo=accesorio/);

    const entries = main(page).getByRole("list", { name: "Entradas del registro" });
    const items = entries.getByRole("listitem");
    await expect(items).toHaveCount(2);
    await expect(items.nth(0)).toContainText("Edición de un accesorio");
    await expect(items.nth(1)).toContainText("Creación de un accesorio");
    await items.nth(0).getByRole("button", { name: "Ver detalle" }).click();
    await expect(items.nth(0)).toContainText("Precio cambiado");
    await expect(items.nth(0)).toContainText("Modelo:");
    await expect(items.nth(0)).not.toContainText("13500");
    await expect(items.nth(0)).not.toContainText("135,00");
  });
});

test.describe("Cifras actualizadas tras cambiar rutas", () => {
  test("Importar, editar, borrar y restaurar una ruta actualiza la página de accesorios", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    const accessory = await apiAccessory(page, {
      modelo: "Zapatillas",
      tipo: "Zapatillas",
      actividades: ["correr"],
    });
    const accessoryUrl = `/accesorios/${accessory.id}`;
    await page.goto(accessoryUrl);
    await expect(usageValue(page, "Salidas")).toHaveText("0");

    await page.goto("/importar");
    await page.getByLabel("Archivos JSON o GPX").setInputFiles({
      name: "senda.gpx",
      mimeType: "application/gpx+xml",
      buffer: gpxFile([track(at("2026-05-01T08:00:00Z"), "running", "Senda")]),
    });
    await expect(main(page)).toContainText("Importada");
    await nav(page, "Accesorios").click();
    await main(page).getByRole("link", { name: "Zapatillas" }).click();
    await expect(usageValue(page, "Salidas")).toHaveText("1");

    await nav(page, "Rutas").click();
    await card(page, "Senda").click();
    await button(page, "Editar").click();
    const form = page.getByRole("form", { name: "Editar la ruta" });
    await form.getByRole("checkbox", { name: /Zapatillas/ }).uncheck();
    await form.getByRole("button", { name: "Guardar" }).click();
    await expect(form).toHaveCount(0);
    await nav(page, "Accesorios").click();
    await main(page).getByRole("link", { name: "Zapatillas" }).click();
    await expect(usageValue(page, "Salidas")).toHaveText("0");

    await nav(page, "Rutas").click();
    await card(page, "Senda").click();
    await button(page, "Editar").click();
    const relink = page.getByRole("form", { name: "Editar la ruta" });
    await relink.getByRole("checkbox", { name: /Zapatillas/ }).check();
    await relink.getByRole("button", { name: "Guardar" }).click();
    await expect(relink).toHaveCount(0);
    await button(page, "Enviar a la papelera").click();
    await expect(page).toHaveURL(/\/rutas$/);
    await nav(page, "Accesorios").click();
    await main(page).getByRole("link", { name: "Zapatillas" }).click();
    await expect(usageValue(page, "Salidas")).toHaveText("0");

    await nav(page, "Rutas").click();
    await page.getByRole("link", { name: "Papelera", exact: true }).click();
    await page.getByRole("checkbox", { name: /Senda/ }).check();
    await button(page, "Restaurar").click();
    await expect(
      page.getByRole("status").filter({ hasText: "Ruta restaurada." }),
    ).toHaveCount(1);
    await page.getByRole("link", { name: "Volver al historial" }).click();
    await nav(page, "Accesorios").click();
    await main(page).getByRole("link", { name: "Zapatillas" }).click();
    await expect(usageValue(page, "Salidas")).toHaveText("1");
  });
});

test("Accesorios en las tarjetas y la lista sin desplazamiento horizontal", async ({
  page,
  baseURL,
}, testInfo) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const [routeId] = await open(page, baseURL!);
  const accessory = await apiAccessory(page, { modelo: "Zapatillas " + "largas ".repeat(10) });
  await page.request.patch(`/api/v1/rutas/${routeId}`, {
    data: { accesorios: [accessory.id] },
  });
  await page.goto("/rutas");
  await expect(main(page)).toContainText("Zapatillas");
  await review(page, testInfo, "accesorios-historial");
  await page.setViewportSize({ width: 360, height: 740 });
  await page.getByRole("link", { name: "Tarjetas" }).click();
  await expect(cards(page).first()).toContainText("Zapatillas");
});
