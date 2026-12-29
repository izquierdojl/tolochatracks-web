import type { Locator, Page } from "@playwright/test";
import { fillLogin } from "./accounts.ts";
import { expect, test } from "./fixtures.ts";
import { main, review, tabOnto } from "./organizar.ts";
import { at, hasHorizontalScroll, newPerson, tabTo, track, uploadTracks } from "./rutas.ts";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const dialog = (page: Page) => page.getByRole("dialog");
const form = (page: Page, name = "Nuevo accesorio") => page.getByRole("form", { name });

async function apiAccessory(
  page: Page,
  data: Record<string, unknown> = {},
): Promise<{
  id: number;
  modelo: string;
  precioCentimos: number;
}> {
  const response = await page.request.post("/api/v1/accesorios", {
    data: {
      modelo: "Zapatillas ficticias",
      precioCentimos: 12000,
      adquirido: "2026-01-01",
      ...data,
    },
  });
  expect(response.status()).toBe(201);
  return response.json();
}

async function openAccessories(page: Page, baseURL: string) {
  await newPerson(page, baseURL);
  await page.goto("/accesorios");
  await expect(page.getByRole("heading", { level: 1, name: "Accesorios" })).toBeVisible();
}

async function makeJpeg(page: Page, width: number, height: number, quality = 0.95) {
  const dataUrl = await page.evaluate(
    ({ width, height, quality }) => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d")!;
      const image = context.createImageData(width, height);
      let seed = 123456789;
      for (let i = 0; i < image.data.length; i += 4) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        image.data[i] = seed & 255;
        image.data[i + 1] = (seed >>> 8) & 255;
        image.data[i + 2] = (seed >>> 16) & 255;
        image.data[i + 3] = 255;
      }
      context.putImageData(image, 0, 0);
      return canvas.toDataURL("image/jpeg", quality);
    },
    { width, height, quality },
  );
  return Buffer.from(dataUrl.split(",")[1]!, "base64");
}

function withExif(jpeg: Buffer) {
  const body = Buffer.from("Exif\0\0GPS 41.00000 -0.30000", "latin1");
  const length = body.length + 2;
  const segment = Buffer.concat([Buffer.from([0xff, 0xe1, length >> 8, length & 0xff]), body]);
  return Buffer.concat([jpeg.subarray(0, 2), segment, jpeg.subarray(2)]);
}

function jpegSize(data: Buffer) {
  let at = 2;
  while (at + 4 <= data.length) {
    if (data[at] !== 0xff) {
      at += 1;
      continue;
    }
    const marker = data[at + 1]!;
    if (marker === 0xd9 || marker === 0xda) break;
    if (marker >= 0xd0 && marker <= 0xd7) {
      at += 2;
      continue;
    }
    const length = data.readUInt16BE(at + 2);
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      return { height: data.readUInt16BE(at + 5), width: data.readUInt16BE(at + 7) };
    }
    at += 2 + length;
  }
  throw new Error("No se encontró el tamaño del JPEG");
}

async function pasteFile(page: Page, buffer: Buffer, type = "image/jpeg") {
  await page.evaluate(
    ({ base64, type }) => {
      const bytes = Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));
      const file = new File([bytes], "pegada.jpg", { type });
      const data = new DataTransfer();
      data.items.add(file);
      const event = new Event("paste", { bubbles: true, cancelable: true });
      Object.defineProperty(event, "clipboardData", { value: data });
      document.querySelector('[aria-label="Foto"]')!.dispatchEvent(event);
    },
    { base64: buffer.toString("base64"), type },
  );
}

function dayInZone(timeZone: string, now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const value = (type: string) => parts.find((part) => part.type === type)!.value;
  return `${value("year")}-${value("month")}-${value("day")}`;
}

async function pasteText(page: Page, text: string) {
  await page.evaluate((value) => {
    const data = new DataTransfer();
    data.setData("text/plain", value);
    const event = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", { value: data });
    document.querySelector('[aria-label="Foto"]')!.dispatchEvent(event);
  }, text);
}

test.describe("Página de accesorios", () => {
  test("Enlace «Accesorios»: aparece solo con sesión y sin desplazamiento a 360 píxeles", async ({
    page,
    baseURL,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Principal" });
    await expect(nav.getByRole("link", { name: "Accesorios" })).toHaveCount(0);
    expect(await hasHorizontalScroll(page)).toBe(false);

    await newPerson(page, baseURL!);
    await expect(nav.getByRole("link", { name: "Accesorios" })).toBeVisible();
    expect(await hasHorizontalScroll(page)).toBe(false);
    const labels = await nav.getByRole("link").allTextContents();
    expect(labels.indexOf("Accesorios")).toBe(labels.indexOf("Rutas") + 1);
  });

  test("Accesorios sin sesión: se abre la ficha, se entra y se ve la pedida", async ({
    page,
    baseURL,
  }) => {
    const person = await newPerson(page, baseURL!);
    const accessory = await apiAccessory(page, { modelo: "Zapatillas guardadas" });
    await page.context().clearCookies();
    await page.goto(`/accesorios/${accessory.id}`);
    await expect(page).toHaveURL(/\/acceso\?volver=/);

    await fillLogin(page, person.email, person.password);

    await expect(page).toHaveURL(new RegExp(`/accesorios/${accessory.id}$`));
    await expect(page.getByRole("heading", { level: 1, name: "Zapatillas guardadas" })).toBeVisible();
  });

  test("Ver los accesorios: primero los de uso y después «Retirados», con sus cifras", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    const active = await apiAccessory(page, { modelo: "Zapatillas en uso" });
    const retired = await apiAccessory(page, { modelo: "Bastones retirados", precioCentimos: 6000 });
    const [routeId] = await uploadTracks(page, [
      track(at("2026-05-01T08:00:00Z"), "running", "Senda"),
    ]);
    expect(
      (
        await page.request.patch(`/api/v1/rutas/${routeId}`, {
          data: { accesorios: [active.id, retired.id] },
        })
      ).status(),
    ).toBe(200);
    expect(
      (
        await page.request.put(`/api/v1/accesorios/${retired.id}/retirada`, {
          data: { fecha: "2026-05-01" },
        })
      ).status(),
    ).toBe(200);
    await page.goto("/accesorios");
    await expect(page.getByRole("heading", { level: 1, name: "Accesorios" })).toBeVisible();

    const inUse = page.getByRole("list", { name: "Accesorios en uso" });
    const retiredSection = page.getByRole("region", { name: "Retirados" });
    await expect(inUse.getByRole("link", { name: active.modelo })).toBeVisible();
    await expect(retiredSection.getByRole("link", { name: retired.modelo })).toBeVisible();
    expect(
      await page.evaluate(() => {
        const activeList = document.querySelector('[aria-label="Accesorios en uso"]');
        const retiredBox = document.querySelector('section[aria-label="Retirados"]');
        return (
          !!activeList &&
          !!retiredBox &&
          Boolean(
            activeList.compareDocumentPosition(retiredBox) &
              Node.DOCUMENT_POSITION_FOLLOWING,
          )
        );
      }),
    ).toBe(true);
    const terms = [
      "Adquirido",
      "Salidas",
      "Kilómetros",
      "Tiempo activo",
      "Coste por salida",
      "Coste por kilómetro",
    ];
    const activeCard = inUse.getByRole("listitem");
    await expect(activeCard.getByRole("link", { name: active.modelo })).toBeVisible();
    await expect(activeCard.locator("dl dt")).toHaveText(terms);
    await expect(main(page).getByText("Días de uso")).toHaveCount(0);
    const usage = (card: Locator, term: string) =>
      card.locator("dl > div").filter({ hasText: term }).locator("dd");
    await expect(usage(activeCard, "Adquirido")).toHaveText("1 de enero de 2026");
    await expect(usage(activeCard, "Salidas")).toHaveText("1");
    await expect(usage(activeCard, "Tiempo activo")).toHaveText("01:00");

    await expect(retiredSection.getByRole("heading", { name: "Retirados" })).toBeVisible();
    const retiredCard = retiredSection.getByRole("listitem");
    await expect(retiredCard.getByRole("link", { name: retired.modelo })).toBeVisible();
    await expect(retiredCard.getByText("Retirado", { exact: true })).toBeVisible();
    await expect(retiredCard.getByText(/Retirado desde el/)).toBeVisible();
    await expect(retiredCard.locator("dl dt")).toHaveText(terms);
    await expect(usage(retiredCard, "Adquirido")).toHaveText("1 de enero de 2026");
    await expect(usage(retiredCard, "Salidas")).toHaveText("1");
    await expect(usage(retiredCard, "Tiempo activo")).toHaveText("01:00");

    for (const item of [active, retired]) {
      await page.goto(`/accesorios/${item.id}`);
      const figures = main(page).locator('dl[aria-label="Cifras de uso"]');
      await expect(figures.locator("dt")).toHaveText(terms);
      await expect(figures.getByText("1 de enero de 2026")).toHaveCount(1);
      await expect(main(page).getByText("1 de enero de 2026")).toHaveCount(1);
    }
  });

  test("Costes sin valor: se muestran como «—»", async ({ page, baseURL }) => {
    await openAccessories(page, baseURL!);
    await apiAccessory(page, { modelo: "Sin rutas" });
    await page.reload();

    const card = main(page).getByRole("listitem").filter({ hasText: "Sin rutas" });
    for (const term of ["Coste por salida", "Coste por kilómetro"]) {
      const value = card.locator("dl > div").filter({ hasText: term }).locator("dd");
      await expect(value).toHaveText("—");
    }
  });

  test("Estados de la página de accesorios: carga, vacío y error con «Reintentar»", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    let mode: "hold" | "pass" | "abort" = "hold";
    await page.route("**/api/v1/accesorios", async (route) => {
      if (route.request().method() !== "GET") return route.continue();
      if (mode === "abort") return route.abort();
      if (mode === "hold") await gate;
      return route.continue();
    });

    await page.goto("/accesorios");
    await expect(page.getByText("Cargando…")).toBeVisible();
    mode = "pass";
    release();
    await expect(main(page)).toContainText("Todavía no tienes accesorios");
    await expect(main(page).getByRole("link", { name: "Crear el primero" })).toBeVisible();

    mode = "abort";
    await page.reload();
    await expect(main(page).getByRole("alert")).toContainText("No se puede conectar");
    mode = "pass";
    await button(page, "Reintentar").click();
    await expect(main(page)).toContainText("Todavía no tienes accesorios");
  });

  test("Accesorios accesibles: lista, ficha, formulario y tipos con teclado a 360 píxeles", async ({
    page,
    baseURL,
  }, testInfo) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await newPerson(page, baseURL!);
    const longModel = "a".repeat(100);
    await page.goto("/accesorios/nuevo");
    await expect(page.getByRole("heading", { level: 1, name: "Nuevo accesorio" })).toBeVisible();
    const createForm = form(page);
    await tabOnto(page, createForm.getByLabel("Modelo"), 100);
    await page.keyboard.type(longModel);
    await tabTo(page, 'form input[inputmode="decimal"]', 100);
    await page.keyboard.type("120");
    expect(await hasHorizontalScroll(page)).toBe(false);
    await review(page, testInfo, "accesorios-formulario");
    await page.setViewportSize({ width: 360, height: 740 });
    await tabTo(page, 'form button[type=submit]', 100);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/accesorios\/\d+$/);
    const accessoryPath = new URL(page.url()).pathname;
    await expect(page.getByRole("heading", { level: 1, name: longModel })).toBeVisible();
    expect(await hasHorizontalScroll(page)).toBe(false);
    await review(page, testInfo, "accesorios-ficha");
    await page.setViewportSize({ width: 360, height: 740 });

    await tabOnto(page, page.getByRole("link", { name: "Volver a los accesorios" }), 100);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("link", { name: longModel })).toBeVisible();
    expect(await hasHorizontalScroll(page)).toBe(false);
    await review(page, testInfo, "accesorios-lista");
    await page.setViewportSize({ width: 360, height: 740 });
    await tabTo(page, `a[href="${accessoryPath}"]`, 100);
    await expect(page.getByRole("link", { name: longModel })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { level: 1, name: longModel })).toBeVisible();

    await tabOnto(page, button(page, "Editar"), 100);
    await page.keyboard.press("Enter");
    const editForm = form(page, "Editar el accesorio");
    await expect(editForm).toBeVisible();
    await tabTo(page, "form textarea", 100);
    await page.keyboard.type("Descripción con teclado");
    await tabTo(page, "form button[type=submit]", 100);
    await page.keyboard.press("Enter");
    await expect(editForm).toHaveCount(0);
    await expect(main(page)).toContainText("Descripción con teclado");

    const image = await makeJpeg(page, 100, 80, 0.8);
    await page.getByLabel("Archivo de foto").setInputFiles({
      name: "foto.jpg",
      mimeType: "image/jpeg",
      buffer: image,
    });
    await expect(page.getByText("Foto guardada.")).toBeVisible();
    await expect(page.getByRole("img", { name: `Foto de ${longModel}` })).toBeVisible();

    await tabOnto(page, button(page, "Retirar"), 100);
    await page.keyboard.press("Enter");
    const retireDialog = dialog(page);
    await expect(retireDialog).toBeVisible();
    const dateField = retireDialog.getByLabel("Fecha de retirada");
    await expect(dateField).toBeFocused();
    await expect(dateField).not.toHaveCSS("outline-style", "none");
    await tabTo(page, 'dialog button[type="submit"]', 100);
    await page.keyboard.press("Enter");
    await expect(main(page)).toContainText("Retirado desde el");
    await expect(button(page, "Reactivar")).toBeVisible();
    expect(await hasHorizontalScroll(page)).toBe(false);

    await tabOnto(page, button(page, "Reactivar"), 100);
    await page.keyboard.press("Enter");
    await expect(main(page)).toContainText("Accesorio reactivado.");
    await expect(button(page, "Retirar")).toBeVisible();
    await expect(main(page)).not.toContainText("Retirado desde el");
    expect(await hasHorizontalScroll(page)).toBe(false);

    await tabOnto(page, button(page, "Quitar foto"), 100);
    await page.keyboard.press("Enter");
    await expect(page.getByText("Foto quitada.")).toBeVisible();
    await expect(page.getByRole("img", { name: `Foto de ${longModel}` })).toHaveCount(0);
    expect(await hasHorizontalScroll(page)).toBe(false);

    await uploadTracks(page, [
      track(at(new Date().toISOString()), "running", "Senda"),
    ]);
    await tabOnto(page, button(page, "Añadir a rutas anteriores"), 100);
    await page.keyboard.press("Enter");
    const previousDialog = dialog(page);
    await expect(previousDialog).toBeVisible();
    await tabTo(page, 'dialog input[type="checkbox"]', 100);
    await tabOnto(page, previousDialog.getByLabel("Correr"), 100);
    await page.keyboard.press("Space");
    await expect(previousDialog.getByRole("status")).toHaveText("Se añadirá a 1 ruta.");
    await tabTo(page, 'dialog button[type="submit"]', 100);
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("status").filter({ hasText: "Se ha añadido a 1 ruta." }),
    ).toHaveCount(1);
    await expect(
      main(page)
        .locator('dl[aria-label="Cifras de uso"] > div')
        .filter({ hasText: "Salidas" })
        .locator("dd"),
    ).toHaveText("1");
    expect(await hasHorizontalScroll(page)).toBe(false);

    await tabOnto(page, button(page, "Eliminar"), 100);
    await page.keyboard.press("Enter");
    const deleteDialog = dialog(page);
    await expect(deleteDialog).toBeVisible();
    await tabTo(page, 'dialog button[type="submit"]', 100);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/accesorios$/);
    await expect(main(page)).toContainText("Accesorio eliminado.");

    await apiAccessory(page, { modelo: "Con tipo", tipo: "Zapatillas" });
    await page.goto("/accesorios/tipos");
    await expect(page.getByRole("heading", { level: 1, name: "Tipos de accesorio" })).toBeVisible();
    expect(await hasHorizontalScroll(page)).toBe(false);
    await review(page, testInfo, "accesorios-tipos");
    await page.setViewportSize({ width: 360, height: 740 });
    await tabTo(page, "li button", 100);
    await page.keyboard.press("Enter");
    const renameDialog = dialog(page);
    await expect(renameDialog.getByLabel("Nombre")).toBeFocused();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("Zapatillas renombradas");
    await page.keyboard.press("Enter");
    await expect(main(page)).toContainText("Zapatillas renombradas");
    await expect(main(page)).toContainText("Tipo renombrado.");

    await tabTo(page, "li button + button", 100);
    await page.keyboard.press("Enter");
    const deleteTypeDialog = dialog(page);
    await expect(deleteTypeDialog).toBeVisible();
    await tabTo(page, 'dialog button[type="submit"]', 100);
    await page.keyboard.press("Enter");
    await expect(main(page)).toContainText("Tipo eliminado.");
    await expect(main(page)).toContainText("Todavía no tienes tipos");
    expect(await hasHorizontalScroll(page)).toBe(false);
  });
});

test.describe("Ficha en la web", () => {
  test("Precio con coma: se guarda y se muestra como 129,95 €", async ({ page, baseURL }) => {
    await newPerson(page, baseURL!);
    await page.goto("/accesorios/nuevo");
    const formPage = form(page);
    await formPage.getByLabel("Modelo").fill("Zapatillas con coma");
    await formPage.getByLabel("Precio en euros").fill("129,95");
    await button(page, "Guardar").click();

    await expect(page).toHaveURL(/\/accesorios\/\d+$/);
    await expect(main(page)).toContainText("129,95 €");

    await button(page, "Editar").click();
    await form(page, "Editar el accesorio").getByLabel("Precio en euros").fill("99.5");
    await button(page, "Guardar").click();
    await expect(main(page)).toContainText("99,50 €");
    await button(page, "Editar").click();
    await form(page, "Editar el accesorio").getByLabel("Precio en euros").fill("129.95");
    await button(page, "Guardar").click();
    await expect(main(page)).toContainText("129,95 €");
  });

  test("Error en el formulario del accesorio: se ve el motivo y se conserva lo escrito", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    await page.goto("/accesorios/nuevo");
    const formPage = form(page);
    await formPage.getByLabel("Modelo").fill("Zapatillas a medias");
    await formPage.getByLabel("Precio en euros").fill("no es un precio");
    await button(page, "Guardar").click();
    await expect(formPage.getByText("Escribe un precio válido")).toBeVisible();
    await expect(formPage.getByLabel("Modelo")).toHaveValue("Zapatillas a medias");

    await formPage.getByLabel("Precio en euros").fill("120,50");
    await page.route(
      "**/api/v1/accesorios",
      (route) =>
        route.fulfill({
          status: 400,
          contentType: "application/json",
          body: JSON.stringify({
            error: {
              code: "VALIDATION_ERROR",
              message: "Los datos enviados no son válidos",
              details: [{ field: "modelo", message: "El modelo no vale" }],
            },
          }),
        }),
      { times: 1 },
    );
    await button(page, "Guardar").click();
    await expect(formPage.getByText("El modelo no vale")).toBeVisible();
    await expect(formPage.getByLabel("Modelo")).toHaveValue("Zapatillas a medias");
    await expect(formPage.getByLabel("Precio en euros")).toHaveValue("120,50");

    await page.route("**/api/v1/accesorios", (route) => route.abort(), { times: 1 });
    await button(page, "Guardar").click();
    await expect(formPage.getByRole("alert")).toContainText("No se puede conectar");
    await expect(formPage.getByLabel("Modelo")).toHaveValue("Zapatillas a medias");
    await expect(formPage.getByLabel("Precio en euros")).toHaveValue("120,50");

    await button(page, "Guardar").click();
    await expect(page).toHaveURL(/\/accesorios\/\d+$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Zapatillas a medias" }),
    ).toBeVisible();
  });

  test("Confirmar la sustitución: indica cuál deja de serlo y solo ocurre si se confirma", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    await apiAccessory(page, {
      modelo: "Zapatillas viejas",
      tipo: "Zapatillas",
      actividades: ["correr"],
    });
    await page.goto("/accesorios/nuevo");
    const formPage = form(page);
    await formPage.getByLabel("Modelo").fill("Zapatillas nuevas");
    await formPage.getByLabel("Tipo").fill("Zapatillas");
    await formPage.getByLabel("Precio en euros").fill("130");
    await formPage.getByLabel("Correr").check();
    await button(page, "Guardar").click();

    const alert = formPage.getByRole("alert");
    await expect(alert).toContainText("Zapatillas viejas");
    await expect(alert).toContainText("correr");
    const list = await (await page.request.get("/api/v1/accesorios")).json();
    expect(list.accesorios).toHaveLength(1);

    await formPage.getByRole("button", { name: "No sustituir" }).click();
    await expect(alert).toHaveCount(0);
    await expect(formPage.getByLabel("Modelo")).toHaveValue("Zapatillas nuevas");
    await button(page, "Guardar").click();
    await formPage.getByRole("button", { name: "Sustituir", exact: true }).click();

    await expect(page).toHaveURL(/\/accesorios\/\d+$/);
    const after = await (await page.request.get("/api/v1/accesorios")).json();
    const byName = new Map(
      (after.accesorios as { modelo: string; actividades: string[] }[]).map((item) => [
        item.modelo,
        item.actividades,
      ]),
    );
    expect(byName.get("Zapatillas nuevas")).toEqual(["correr"]);
    expect(byName.get("Zapatillas viejas")).toEqual([]);
  });

  test("Retirar desde la ficha: fecha propuesta de hoy y ofrece Reactivar", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    const utcDay = new Date().toISOString().slice(0, 10);
    const zone = ["Pacific/Kiritimati", "Pacific/Pago_Pago"].find(
      (candidate) => dayInZone(candidate) !== utcDay,
    )!;
    expect(dayInZone(zone)).not.toBe(utcDay);
    expect(
      (
        await page.request.patch("/api/v1/cuenta", {
          data: { zonaHoraria: zone },
        })
      ).status(),
    ).toBe(200);
    const accessory = await apiAccessory(page, { modelo: "Bastones" });
    await page.goto(`/accesorios/${accessory.id}`);
    await button(page, "Retirar").click();
    const retire = dialog(page);
    const fecha = retire.getByLabel("Fecha de retirada");
    await expect(fecha).toHaveValue(dayInZone(zone));

    await retire.getByRole("button", { name: "Retirar", exact: true }).click();

    await expect(main(page)).toContainText(/Retirado desde el/);
    await expect(button(page, "Reactivar")).toBeVisible();
    await expect(main(page)).toContainText("Retirado el");
  });

  test("Eliminar desde la ficha: indica rutas, avisa y solo ocurre si se confirma", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    const accessory = await apiAccessory(page, {
      modelo: "Zapatillas con ruta",
      tipo: "Zapatillas",
      actividades: ["correr"],
    });
    const importRoute = async (id: string, hour: string) => {
      const response = await page.request.post("/api/v1/importaciones", {
        data: Buffer.from(
          JSON.stringify({
            formato: 3,
            id,
            actividad: "correr",
            inicio: `2026-05-01T${hour}:00:00.000Z`,
            fin: `2026-05-01T${hour}:01:00.000Z`,
            duracionSegundos: 60,
            puntos: Array.from({ length: 61 }, (_, i) => ({
              lat: 41 + i * 0.000018,
              lon: -0.3,
              t: new Date(
                Date.parse(`2026-05-01T${hour}:00:00.000Z`) + i * 1000,
              ).toISOString(),
            })),
          }),
        ),
        headers: { "Content-Type": "application/octet-stream" },
      });
      expect(response.status()).toBe(200);
      return (await response.json()).resultados[0].ruta.id as number;
    };
    const route = await importRoute("ruta-acc", "08");
    const trashed = await importRoute("ruta-acc-papelera", "09");
    expect(
      (
        await page.request.post("/api/v1/rutas/papelera", {
          data: { rutas: [trashed] },
        })
      ).status(),
    ).toBe(204);
    const detail = await (
      await page.request.get(`/api/v1/accesorios/${accessory.id}`)
    ).json();
    expect(detail.rutas).toBe(2);
    expect(detail.uso.salidas).toBe(1);

    await page.goto(`/accesorios/${accessory.id}`);
    await expect(main(page)).toContainText("Salidas");
    await button(page, "Eliminar").click();
    const remove = dialog(page);
    await expect(remove).toContainText("Afecta a 2 rutas");
    await expect(remove).toContainText("no se borran");
    await expect(remove).toContainText("No se puede deshacer");
    await expect(remove).toContainText("retirarlo");
    await remove.getByRole("button", { name: "Cancelar" }).click();
    await expect(page).toHaveURL(new RegExp(`/accesorios/${accessory.id}$`));

    await button(page, "Eliminar").click();
    await dialog(page).getByRole("button", { name: "Eliminar", exact: true }).click();
    await expect(page).toHaveURL(/\/accesorios$/);
    await expect(main(page)).toContainText("Accesorio eliminado.");
    await expect(main(page)).toContainText("Todavía no tienes accesorios");
    const routeResponse = await page.request.get(`/api/v1/rutas/${route}/estadisticas`);
    expect(routeResponse.status()).toBe(200);
    const paperera = await (await page.request.get("/api/v1/papelera")).json();
    expect(
      (paperera.rutas as { id: number }[]).some((item) => item.id === trashed),
    ).toBe(true);
  });

  test("Ficha inexistente: mismo aviso para una ajena o inexistente, con enlace a los accesorios", async ({
    page,
    baseURL,
    newContext,
  }) => {
    await newPerson(page, baseURL!);
    const secondContext = await newContext();
    const other = await secondContext.newPage();
    await newPerson(other, baseURL!);
    const foreign = await apiAccessory(other, { modelo: "De otra cuenta" });

    await page.goto("/accesorios/999999");
    await expect(page.getByRole("heading", { name: "El accesorio no existe" })).toBeVisible();
    const missingText = await main(page).innerText();

    await page.goto(`/accesorios/${foreign.id}`);
    await expect(page.getByRole("heading", { name: "El accesorio no existe" })).toBeVisible();
    expect(await main(page).innerText()).toBe(missingText);
    await page.getByRole("link", { name: "Volver a los accesorios" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Accesorios" })).toBeVisible();
  });
});

test.describe("Foto del accesorio en la web", () => {
  test("Subir una foto grande: se guarda entera, con proporciones y sin las coordenadas", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    const accessory = await apiAccessory(page, { modelo: "Zapatillas con foto" });
    await page.goto(`/accesorios/${accessory.id}`);
    const raw = await makeJpeg(page, 2200, 1400, 0.95);
    expect(raw.length).toBeGreaterThan(1_000_000);
    const sent = withExif(raw);
    let uploaded: Buffer | undefined;
    await page.route(/\/api\/v1\/accesorios\/\d+\/foto/, async (route) => {
      if (route.request().method() === "PUT") {
        uploaded = route.request().postDataBuffer() ?? undefined;
      }
      await route.continue();
    });

    await page.getByLabel("Archivo de foto").setInputFiles({
      name: "grande.jpg",
      mimeType: "image/jpeg",
      buffer: sent,
    });

    await expect(page.getByText("Foto guardada.")).toBeVisible();
    expect(uploaded).toBeDefined();
    expect(uploaded!.toString("latin1")).not.toContain("41.00000");
    expect(uploaded!.toString("latin1")).not.toContain("Exif");
    const size = jpegSize(uploaded!);
    expect(Math.max(size.width, size.height)).toBeLessThanOrEqual(1024);
    expect(size.width).toBe(1024);
    expect(size.height).toBeGreaterThanOrEqual(650);
    expect(size.height).toBeLessThanOrEqual(655);
    const saved = await page.request.get(`/api/v1/accesorios/${accessory.id}/foto`);
    expect(saved.status()).toBe(200);
    const stored = jpegSize(Buffer.from(await saved.body()));
    expect(stored).toEqual(size);
    await expect(page.getByRole("img", { name: "Foto de Zapatillas con foto" })).toBeVisible();
  });

  test("Pegar una imagen: se guarda como foto del accesorio", async ({ page, baseURL }) => {
    await newPerson(page, baseURL!);
    const accessory = await apiAccessory(page, { modelo: "Zapatillas pegadas" });
    await page.goto(`/accesorios/${accessory.id}`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Zapatillas pegadas" }),
    ).toBeVisible();
    const image = await makeJpeg(page, 120, 80, 0.8);

    await pasteFile(page, image);

    await expect(page.getByText("Foto guardada.")).toBeVisible();
    await expect(
      page.getByRole("img", { name: "Foto de Zapatillas pegadas" }),
    ).toBeVisible();
  });

  test("Pegar una imagen: botón «Pegar» desde el portapapeles", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    const image = await makeJpeg(page, 100, 80, 0.8);
    await page.addInitScript((base64) => {
      const bytes = Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));
      const blob = new Blob([bytes], { type: "image/jpeg" });
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          read: async () => [
            { types: ["image/jpeg"], getType: async () => blob },
          ],
        },
      });
    }, image.toString("base64"));
    const accessory = await apiAccessory(page, { modelo: "Zapatillas con botón Pegar" });
    await page.goto(`/accesorios/${accessory.id}`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Zapatillas con botón Pegar" }),
    ).toBeVisible();
    await expect(button(page, "Pegar")).toBeVisible();

    await button(page, "Pegar").click();

    await expect(page.getByText("Foto guardada.")).toBeVisible();
    await expect(
      page.getByRole("img", { name: "Foto de Zapatillas con botón Pegar" }),
    ).toBeVisible();
  });

  test("Pegar algo que no es una imagen: no se envía nada y explica cómo copiarla", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    const accessory = await apiAccessory(page, { modelo: "Zapatillas con foto" });
    await page.goto(`/accesorios/${accessory.id}`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Zapatillas con foto" }),
    ).toBeVisible();
    const requests: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/foto")) requests.push(request.method());
    });

    await pasteText(page, "https://ejemplo.invalido/foto.jpg");

    await expect(main(page).getByRole("alert")).toContainText("Copiar imagen");
    expect(requests).toEqual([]);
    const photo = await page.request.get(`/api/v1/accesorios/${accessory.id}/foto`);
    expect(photo.status()).toBe(404);
  });

  test("Foto ilegible: no se envía nada, explica el motivo y conserva la anterior", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    const accessory = await apiAccessory(page, { modelo: "Zapatillas con foto" });
    await page.goto(`/accesorios/${accessory.id}`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Zapatillas con foto" }),
    ).toBeVisible();
    const small = await makeJpeg(page, 100, 100, 0.8);
    await page.getByLabel("Archivo de foto").setInputFiles({
      name: "pequena.jpg",
      mimeType: "image/jpeg",
      buffer: small,
    });
    await expect(page.getByText("Foto guardada.")).toBeVisible();
    await expect(page.getByRole("img", { name: "Foto de Zapatillas con foto" })).toBeVisible();
    const requests: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/foto") && request.method() === "PUT") {
        requests.push(request.url());
      }
    });

    await page.getByLabel("Archivo de foto").setInputFiles({
      name: "demasiado.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.alloc(25 * 1024 * 1024 + 1),
    });
    await expect(main(page).getByRole("alert")).toContainText("no puede superar 25 MB");
    expect(requests).toEqual([]);

    await page.getByLabel("Archivo de foto").setInputFiles({
      name: "rota.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.from("esto no es una imagen"),
    });
    await expect(main(page).getByRole("alert")).toContainText("No se puede leer esa imagen");
    expect(requests).toEqual([]);
    await expect(page.getByRole("img", { name: "Foto de Zapatillas con foto" })).toBeVisible();
  });

  test("Fallo de la foto al crear: el accesorio queda creado y se puede reintentar", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    await page.goto("/accesorios/nuevo");
    const formPage = form(page);
    const image = await makeJpeg(page, 150, 100, 0.8);
    await formPage.getByLabel("Modelo").fill("Zapatillas con foto fallida");
    await formPage.getByLabel("Precio en euros").fill("90");
    await formPage.getByLabel("Archivo de foto").setInputFiles({
      name: "foto.jpg",
      mimeType: "image/jpeg",
      buffer: image,
    });
    await page.route(/\/api\/v1\/accesorios\/\d+\/foto/, (route) => route.abort(), { times: 1 });

    await button(page, "Guardar").click();

    await expect(page).toHaveURL(/\/accesorios\/\d+$/);
    const id = Number(page.url().split("/").pop());
    await expect(page.getByRole("alert")).toContainText("no se ha podido guardar la foto");
    expect((await page.request.get(`/api/v1/accesorios/${id}`)).status()).toBe(200);

    await page.getByLabel("Archivo de foto").setInputFiles({
      name: "foto.jpg",
      mimeType: "image/jpeg",
      buffer: image,
    });
    await expect(page.getByText("Foto guardada.")).toBeVisible();
    await expect(
      page.getByRole("img", { name: "Foto de Zapatillas con foto fallida" }),
    ).toBeVisible();
  });
});

test.describe("Buscar una foto", () => {
  test("Enlace de búsqueda: abre DuckDuckGo con el modelo y conserva lo escrito", async ({
    page,
    external,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    await page.goto("/accesorios/nuevo");
    const formPage = form(page);
    await formPage.getByLabel("Modelo").fill("Zapatillas Ficticias");

    const link = formPage.getByRole("link", { name: "Buscar imágenes" });
    await expect(link).toHaveAttribute("target", "_blank");
    const [popup] = await Promise.all([
      page.context().waitForEvent("page"),
      link.click(),
    ]);
    await expect.poll(() => popup.url()).toContain("duckduckgo.com");
    const url = new URL(popup.url());
    expect(url.searchParams.get("q")).toBe("Zapatillas Ficticias");
    expect(external.requests.map((request) => request.url())).toContainEqual(linkUrl(url));
    await expect(formPage.getByLabel("Modelo")).toHaveValue("Zapatillas Ficticias");
  });

  test("Sin modelo: no se ofrece el enlace", async ({ page, baseURL }) => {
    await newPerson(page, baseURL!);
    await page.goto("/accesorios/nuevo");
    await expect(form(page).getByRole("link", { name: "Buscar imágenes" })).toHaveCount(0);
    await form(page).getByLabel("Modelo").fill("Zapatillas");
    await expect(form(page).getByRole("link", { name: "Buscar imágenes" })).toBeVisible();
  });

  test("Accesorios sin terceros: lista, ficha y formulario no piden nada fuera", async ({
    page,
    external,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    const accessory = await apiAccessory(page, { modelo: "Zapatillas" });
    await page.goto("/accesorios");
    await expect(main(page)).toContainText("Zapatillas");
    await page.goto(`/accesorios/${accessory.id}`);
    await expect(page.getByRole("heading", { level: 1, name: "Zapatillas" })).toBeVisible();
    await page.goto("/accesorios/nuevo");
    await form(page).getByLabel("Modelo").fill("Zapatillas");
    await expect(form(page).getByRole("link", { name: "Buscar imágenes" })).toBeVisible();

    expect(external.requests).toEqual([]);
  });
});

function linkUrl(url: URL) {
  return `https://duckduckgo.com/?iax=images&ia=images&q=${encodeURIComponent(
    url.searchParams.get("q") ?? "",
  )}`;
}

test.describe("Tipos en la web", () => {
  test("Sugerir un tipo: «zap» ofrece «Zapatillas» y se elige con el teclado", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    await apiAccessory(page, { modelo: "Otra", tipo: "Zapatillas" });
    await page.goto("/accesorios/nuevo");
    const formPage = form(page);
    const type = formPage.getByLabel("Tipo", { exact: true });
    await type.fill("zap");

    await expect(page.getByRole("option", { name: "Zapatillas" })).toBeVisible();
    await type.press("ArrowDown");
    await type.press("Enter");
    await expect(type).toHaveValue("Zapatillas");
  });

  test("Unir tipos desde la página: avisa y solo ocurre si se confirma", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    const first = await apiAccessory(page, {
      modelo: "Zapas viejas",
      tipo: "Zapas",
      actividades: ["caminar"],
    });
    const second = await apiAccessory(page, {
      modelo: "Zapatillas nuevas",
      tipo: "Zapatillas",
      actividades: ["caminar"],
    });
    await page.goto("/accesorios/tipos");
    const rows = main(page).getByRole("listitem");
    await expect(rows).toHaveCount(2);

    await button(page, "Renombrar Zapas").click();
    await dialog(page).getByLabel("Nombre").fill("Zapatillas");
    await button(page, "Guardar").click();
    const alert = dialog(page).getByRole("alert");
    await expect(alert).toContainText("se unirán");
    await expect(alert).toContainText("actividad por defecto");
    await expect(rows).toHaveCount(2);
    await button(page, "Unir").click();

    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText("Zapatillas");
    await expect(main(page)).toContainText("Tipos unidos.");
    const old = await (await page.request.get(`/api/v1/accesorios/${first.id}`)).json();
    const kept = await (await page.request.get(`/api/v1/accesorios/${second.id}`)).json();
    expect(old).toMatchObject({ tipo: { nombre: "Zapatillas" }, actividades: [] });
    expect(kept).toMatchObject({ tipo: { nombre: "Zapatillas" }, actividades: ["caminar"] });
  });

  test("Eliminar un tipo desde la página: indica cuántos afecta y pide confirmación", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    await apiAccessory(page, { modelo: "Uno", tipo: "Bastones" });
    await apiAccessory(page, { modelo: "Dos", tipo: "Bastones" });
    await page.goto("/accesorios/tipos");

    await button(page, "Eliminar Bastones").click();
    const remove = dialog(page);
    await expect(remove).toContainText("Afecta a 2 accesorios");
    await expect(remove).toContainText("no se borran");
    await remove.getByRole("button", { name: "Cancelar" }).click();
    await expect(main(page).getByRole("listitem")).toHaveCount(1);
    await button(page, "Eliminar Bastones").click();
    await remove.getByRole("button", { name: "Eliminar", exact: true }).click();

    await expect(main(page)).toContainText("Tipo eliminado.");
    await expect(main(page)).toContainText("Todavía no tienes tipos");
  });

  test("Página sin tipos: explica cómo crear el primero o muestra el error con «Reintentar»", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    await page.route("**/api/v1/tipos-accesorio", (route) => route.abort(), { times: 1 });
    await page.goto("/accesorios/tipos");
    await expect(main(page).getByRole("alert")).toContainText("No se puede conectar");
    await button(page, "Reintentar").click();

    await expect(main(page)).toContainText("Todavía no tienes tipos");
    await expect(main(page).getByRole("link", { name: "Crear un accesorio" })).toBeVisible();
  });
});
