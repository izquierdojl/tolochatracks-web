import type { Page } from "@playwright/test";
import { avatarProblem } from "../../apps/api/src/accounts/avatar-image.ts";
import { createPerson, PASSWORD, signIn, uniqueEmail, userMenu } from "./accounts.ts";
import { expect, test } from "./fixtures.ts";
import { review } from "./organizar.ts";
import { hasHorizontalScroll, newPerson, tabTo } from "./rutas.ts";

const WELCOME = "Archiva y analiza tus rutas";
const h1 = (page: Page) => page.getByRole("heading", { level: 1 });
const main = (page: Page) => page.getByRole("main");
const banner = (page: Page) => page.getByRole("banner");
const headerImage = (page: Page) => userMenu(page).locator("img");
const pageImage = (page: Page) => main(page).locator("img");
const headerInitials = (page: Page) => userMenu(page).locator("[data-avatar=iniciales]");
const pageInitials = (page: Page) => main(page).locator("[data-avatar=iniciales]");
const fileInput = (page: Page) => page.getByLabel("Foto para el avatar");
const settingsLink = (page: Page) => banner(page).getByRole("link", { name: "Configuración" });
const logoutButton = (page: Page) => page.getByRole("button", { name: "Cerrar sesión" });
const radio = (page: Page, name: string) => page.getByRole("radio", { name, exact: true });
const about = (page: Page) => main(page).getByRole("region", { name: "Acerca de" });

const failure = (message: string) => ({
  status: 500,
  json: { error: { code: "INTERNAL_ERROR", message, details: [] } },
});

async function settings(page: Page, baseURL: string, name?: string) {
  const person = await createPerson(baseURL, name ? { name } : {});
  await signIn(page, person);
  await page.goto("/configuracion");
  await expect(h1(page)).toHaveText("Configuración");
  return person;
}

interface Photo {
  width: number;
  height: number;
  /** Franjas de color, de izquierda a derecha, como fracción de la anchura. */
  stripes: [color: [number, number, number], until: number][];
  noise?: number;
}

/** Una foto ficticia, dibujada por el navegador. */
async function photo(page: Page, options: Photo): Promise<Buffer> {
  const data = await page.evaluate(({ width, height, stripes, noise = 0 }) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d")!;
    const image = context.createImageData(width, height);
    let seed = 1;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const [color] = stripes.find(([, until]) => x < until * width)!;
        seed = (seed * 48271) % 2147483647;
        const shift = (seed % (2 * noise + 1)) - noise;
        const at = (y * width + x) * 4;
        for (let c = 0; c < 3; c++) image.data[at + c] = color[c]! + shift;
        image.data[at + 3] = 255;
      }
    }
    context.putImageData(image, 0, 0);
    return canvas.toDataURL("image/jpeg", 0.95).split(",")[1]!;
  }, options);
  return Buffer.from(data, "base64");
}

const RED: [number, number, number] = [200, 30, 30];
const GREEN: [number, number, number] = [30, 160, 30];
const BLUE: [number, number, number] = [30, 30, 200];
const small: Photo = { width: 320, height: 240, stripes: [[GREEN, 1]] };

const file = (buffer: Buffer, name = "foto.jpg", mimeType = "image/jpeg") => ({
  name,
  mimeType,
  buffer,
});

async function choose(page: Page, buffer: Buffer) {
  await fileInput(page).setInputFiles(file(buffer));
  await expect(main(page).getByRole("status")).toHaveText("Avatar guardado.");
}

/** El color de unos puntos del avatar guardado, por su canal dominante. */
async function colorsAt(page: Page, points: [number, number][]) {
  return page.evaluate(async (wanted) => {
    const blob = await (await fetch("/api/v1/cuenta/avatar")).blob();
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    return {
      size: [bitmap.width, bitmap.height],
      colors: wanted.map(([x, y]) => {
        const [r, g, b] = context.getImageData(x, y, 1, 1).data;
        return ["rojo", "verde", "azul"][[r!, g!, b!].indexOf(Math.max(r!, g!, b!))];
      }),
    };
  }, points);
}

/** `APP1` con orientación y coordenadas inventadas, justo detrás de `SOI`. */
function withExif(jpeg: Buffer, orientation: number): Buffer {
  const tiff = Buffer.alloc(140);
  tiff.write("II");
  tiff.writeUInt16LE(42, 2);
  tiff.writeUInt32LE(8, 4);
  const entry = (at: number, tag: number, type: number, count: number, value: number) => {
    tiff.writeUInt16LE(tag, at);
    tiff.writeUInt16LE(type, at + 2);
    tiff.writeUInt32LE(count, at + 4);
    tiff.writeUInt32LE(value, at + 8);
  };
  // IFD0: orientación y puntero a las coordenadas.
  tiff.writeUInt16LE(2, 8);
  entry(10, 0x0112, 3, 1, orientation);
  entry(22, 0x8825, 4, 1, 38);
  // IFD de GPS: 41° 0' 0" N, 0° 18' 0" O.
  tiff.writeUInt16LE(4, 38);
  entry(40, 1, 2, 2, "N".charCodeAt(0));
  entry(52, 2, 5, 3, 92);
  entry(64, 3, 2, 2, "W".charCodeAt(0));
  entry(76, 4, 5, 3, 116);
  [41, 0, 0, 0, 18, 0].forEach((value, i) => {
    tiff.writeUInt32LE(value, 92 + i * 8);
    tiff.writeUInt32LE(1, 96 + i * 8);
  });
  const body = Buffer.concat([Buffer.from("Exif\0\0"), tiff]);
  const app1 = Buffer.from([0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 0xff]);
  return Buffer.concat([jpeg.subarray(0, 2), app1, body, jpeg.subarray(2)]);
}

test.describe("Menú de usuario", () => {
  test("Abrir y cerrar el menú: con Escape, pulsando fuera, al salir el foco y al elegir un enlace", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    const menu = userMenu(page);
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await expect(logoutButton(page)).toBeHidden();

    await menu.click();
    await expect(menu).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    await expect(logoutButton(page)).toBeHidden();
    await expect(menu).toBeFocused();

    await menu.click();
    await h1(page).click();
    await expect(logoutButton(page)).toBeHidden();
    await expect(menu).not.toBeFocused();

    await menu.click();
    await logoutButton(page).focus();
    await page.keyboard.press("Tab");
    await expect(logoutButton(page)).toBeHidden();

    await menu.click();
    await settingsLink(page).click();
    await expect(h1(page)).toHaveText("Configuración");
    await expect(logoutButton(page)).toBeHidden();
    // También si ya se está en la página elegida.
    await menu.click();
    await settingsLink(page).click();
    await expect(logoutButton(page)).toBeHidden();
    // Y el propio control lo cierra, sin cerrar la sesión.
    await menu.click();
    await menu.click();
    await expect(logoutButton(page)).toBeHidden();
    await page.reload();
    await expect(menu).toBeVisible();
  });

  test("Cerrar sesión desde el menú: la presentación sin datos de la cuenta", async ({
    page,
    baseURL,
  }) => {
    const person = await newPerson(page, baseURL!);

    await userMenu(page).click();
    await logoutButton(page).click();

    await expect(h1(page)).toHaveText(WELCOME);
    await expect(userMenu(page)).toHaveCount(0);
    for (const text of [person.name, person.email]) {
      await expect(page.locator("body")).not.toContainText(text);
    }
  });

  test("Fallo al cerrar la sesión: se avisa y la sesión y el menú siguen disponibles", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    await page.route("**/api/v1/sesion", (route) =>
      route.request().method() === "DELETE" ? route.abort() : route.continue(),
    );

    await userMenu(page).click();
    await logoutButton(page).click();

    await expect(page.getByRole("alert")).toContainText("No se ha podido cerrar la sesión");
    await expect(logoutButton(page)).toBeVisible();
    await expect(h1(page)).toHaveText("Panel");
    await page.unroute("**/api/v1/sesion");
    await logoutButton(page).click();
    await expect(h1(page)).toHaveText(WELCOME);
  });

  test("Menú con teclado: se abre, se recorre con el foco visible y anuncia de quién es", async ({
    page,
    baseURL,
  }) => {
    const person = await newPerson(page, baseURL!);
    const menu = page.getByRole("button", { name: `Menú de usuario: ${person.name}` });

    await tabTo(page, "header button[aria-expanded]");
    await expect(menu).toBeFocused();
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await page.keyboard.press("Enter");
    await expect(menu).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Tab");
    await expect(banner(page).getByRole("link", { name: "Registro" })).toBeFocused();
    await expect(banner(page).getByRole("link", { name: "Registro" })).not.toHaveCSS(
      "outline-style",
      "none",
    );
    await page.keyboard.press("Tab");
    await expect(settingsLink(page)).toBeFocused();
    await expect(settingsLink(page)).not.toHaveCSS("outline-style", "none");
    await page.keyboard.press("Tab");
    await expect(logoutButton(page)).toBeFocused();
    await expect(logoutButton(page)).not.toHaveCSS("outline-style", "none");
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Enter");

    await expect(h1(page)).toHaveText("Configuración");
  });

  test("Menú con la contraseña temporal: solo se ofrece «Cerrar sesión»", async ({
    page,
    baseURL,
  }) => {
    const person = await createPerson(baseURL!, { temporary: true, role: "administrador" });
    const avatars: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/cuenta/avatar")) avatars.push(request.url());
    });
    await signIn(page, person);

    await userMenu(page).click();

    await expect(logoutButton(page)).toBeVisible();
    await expect(banner(page).getByRole("link", { name: /Registro|Configuración|Cuentas/ })).toHaveCount(0);
    expect(avatars).toEqual([]);
    await logoutButton(page).click();
    await expect(h1(page)).toHaveText(WELCOME);
  });
});

test.describe("Página de configuración", () => {
  test("Elegir la vista por defecto: se guarda al pulsarla, se confirma y «Rutas» abre las tarjetas", async ({
    page,
    baseURL,
  }) => {
    await settings(page, baseURL!);
    await expect(radio(page, "Lista")).toBeChecked();

    await main(page).getByText("Tarjetas", { exact: true }).click();

    await expect(main(page).getByRole("status")).toHaveText("Vista guardada.");
    await page.reload();
    await expect(radio(page, "Tarjetas")).toBeChecked();
    await banner(page).getByRole("link", { name: "Rutas" }).click();
    await expect(
      main(page).getByRole("navigation", { name: "Vista" }).locator("[aria-current=page]"),
    ).toHaveText("Tarjetas");
  });

  test("Fallo al guardar la vista: se ve el motivo y vuelve a quedar marcada la anterior", async ({
    page,
    baseURL,
  }) => {
    await settings(page, baseURL!);
    await page.route("**/api/v1/cuenta", (route) => route.fulfill(failure("No se ha guardado")));

    await radio(page, "Lista").focus();
    await page.keyboard.press("ArrowRight");

    await expect(main(page).getByRole("alert")).toContainText("No se ha guardado");
    await expect(radio(page, "Lista")).toBeChecked();
    await expect(radio(page, "Tarjetas")).not.toBeChecked();
    // Se puede volver a intentar.
    await page.unroute("**/api/v1/cuenta");
    await main(page).getByText("Tarjetas", { exact: true }).click();
    await expect(main(page).getByRole("status")).toHaveText("Vista guardada.");
    await expect(radio(page, "Tarjetas")).toBeChecked();
  });

  test("Fallo al guardar la vista: sin conexión también se ve el motivo en cada ajuste", async ({
    page,
    context,
    baseURL,
  }) => {
    const person = await settings(page, baseURL!);
    // Con todo cargado antes de cortar la conexión.
    await expect(page.getByLabel("Zona horaria").locator("option").nth(1)).toBeAttached();
    const picture = await photo(page, small);
    const offline = main(page)
      .getByRole("alert")
      .filter({ hasText: "No se puede conectar con el servicio" });
    await context.setOffline(true);

    await main(page).getByText("Tarjetas", { exact: true }).click();
    await expect(offline).toHaveCount(1);
    await expect(radio(page, "Lista")).toBeChecked();

    await fileInput(page).setInputFiles(file(picture));
    await expect(offline).toHaveCount(2);
    await expect(main(page).getByRole("button", { name: "Elegir foto" })).toHaveAttribute(
      "aria-disabled",
      "false",
    );

    await page.getByLabel("Nombre", { exact: true }).fill("Otro nombre");
    await page.getByRole("button", { name: "Guardar datos" }).click();
    await expect(offline).toHaveCount(3);

    // Al volver la conexión no se envía nada por su cuenta.
    await context.setOffline(false);
    await page.reload();
    await expect(page.getByLabel("Nombre", { exact: true })).toHaveValue(person.name);
    await expect(radio(page, "Lista")).toBeChecked();
    await expect(pageInitials(page)).toBeVisible();
  });

  test("Datos sin guardar: cambiar el avatar o la vista no toca ni guarda el nombre escrito", async ({
    page,
    baseURL,
  }) => {
    const person = await settings(page, baseURL!);
    const name = page.getByLabel("Nombre", { exact: true });
    await name.fill("Nombre a medias");

    await choose(page, await photo(page, small));
    await main(page).getByText("Calendario", { exact: true }).click();
    await expect(main(page).getByRole("status").filter({ hasText: "Vista" })).toBeVisible();

    await expect(name).toHaveValue("Nombre a medias");
    await expect(userMenu(page)).toHaveAccessibleName(`Menú de usuario: ${person.name}`);
    await page.reload();
    await expect(name).toHaveValue(person.name);
  });

  test("Configuración en el móvil: nombre y correo largos sin desplazamiento horizontal", async ({
    page,
    baseURL,
  }, testInfo) => {
    const person = await createPerson(baseURL!, {
      name: "Nombre-muy-largo-sin-espacios-de-la-sierra-de-Tolocha-en-el-Bajo-Aragón",
      email: `correo-muy-largo-de-prueba-sin-datos-reales-${uniqueEmail()}`,
      role: "administrador",
    });
    await page.setViewportSize({ width: 360, height: 740 });
    await signIn(page, person);
    await page.goto("/configuracion");
    await expect(h1(page)).toHaveText("Configuración");
    await expect(main(page)).toContainText(person.email);
    await choose(page, await photo(page, small));
    expect(await hasHorizontalScroll(page)).toBe(false);

    await review(page, testInfo, "configuracion");
    await userMenu(page).click();
    await expect(logoutButton(page)).toBeInViewport({ ratio: 1 });
    await expect(settingsLink(page)).toBeInViewport({ ratio: 1 });
    expect(await hasHorizontalScroll(page)).toBe(false);
    await review(page, testInfo, "menu");
  });
});

test.describe("Avatar en la web", () => {
  test("Poner un avatar: una foto apaisada de varios megas, recortada y sin recargar", async ({
    page,
    baseURL,
  }) => {
    await settings(page, baseURL!);
    await page.evaluate(() => Object.assign(window, { sinRecargar: true }));
    const large = await photo(page, {
      width: 3000,
      height: 2000,
      stripes: [
        [RED, 1 / 6],
        [GREEN, 5 / 6],
        [BLUE, 1],
      ],
      noise: 25,
    });
    expect(large.length).toBeGreaterThan(2 * 1024 * 1024);

    await choose(page, large);

    await expect(headerImage(page)).toBeVisible();
    await expect(pageImage(page)).toBeVisible();
    await expect.poll(() => pageImage(page).evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(256);
    // Las franjas de los lados quedan fuera del cuadrado central.
    expect(await colorsAt(page, [[3, 128], [128, 128], [252, 128]])).toEqual({
      size: [256, 256],
      colors: ["verde", "verde", "verde"],
    });
    expect(await page.evaluate(() => "sinRecargar" in window)).toBe(true);

    // Otra foto sustituye a la anterior, también a la vista.
    const before = await headerImage(page).getAttribute("src");
    await choose(page, await photo(page, small));
    await expect(headerImage(page)).not.toHaveAttribute("src", before!);
  });

  test("Foto girada: con la orientación en los metadatos, el avatar se ve derecho", async ({
    page,
    baseURL,
  }) => {
    await settings(page, baseURL!);
    // Apaisada, con rojo a la izquierda: girada 90°, el rojo queda arriba.
    const sideways = await photo(page, {
      width: 400,
      height: 200,
      stripes: [
        [RED, 0.5],
        [BLUE, 1],
      ],
    });

    await choose(page, withExif(sideways, 6));

    expect((await colorsAt(page, [[20, 20], [236, 20], [20, 236], [236, 236]])).colors).toEqual([
      "rojo",
      "rojo",
      "azul",
      "azul",
    ]);
  });

  test("Foto con ubicación: lo que se envía no contiene las coordenadas", async ({
    page,
    baseURL,
  }) => {
    await settings(page, baseURL!);
    const located = withExif(await photo(page, small), 1);
    expect(located.includes("Exif")).toBe(true);
    const sent = page.waitForRequest(
      (request) => request.url().endsWith("/cuenta/avatar") && request.method() === "PUT",
    );

    await choose(page, located);

    const body = (await sent).postDataBuffer()!;
    expect(body.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
    expect(avatarProblem(body)).toBeNull();
    expect(body.includes("Exif")).toBe(false);
    expect(body.includes(located.subarray(6, 146))).toBe(false);
  });

  test("Quitar el avatar: vuelven las iniciales en la página y en la cabecera", async ({
    page,
    baseURL,
  }) => {
    await settings(page, baseURL!, "Ana del Pinar");
    await expect(main(page).getByRole("button", { name: "Quitar" })).toHaveCount(0);
    await choose(page, await photo(page, small));

    await main(page).getByRole("button", { name: "Quitar" }).click();

    await expect(main(page).getByRole("status")).toHaveText("Avatar quitado.");
    await expect(pageInitials(page)).toHaveText("AD");
    await expect(headerInitials(page)).toHaveText("AD");
    await expect(page.locator("img[src*='/cuenta/avatar']")).toHaveCount(0);
    await page.reload();
    await expect(headerInitials(page)).toHaveText("AD");
  });

  test("Sin avatar: iniciales con contraste en ambos temas, también si la imagen no carga", async ({
    page,
    baseURL,
  }) => {
    await settings(page, baseURL!, "Ana del Pinar");
    const contrast = () =>
      pageInitials(page).evaluate((element) => {
        const luminance = (color: string) => {
          const context = document.createElement("canvas").getContext("2d")!;
          context.fillStyle = color;
          context.fillRect(0, 0, 1, 1);
          const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].map((value) => {
            const c = value / 255;
            return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
        };
        const style = getComputedStyle(element);
        const [low, high] = [luminance(style.color), luminance(style.backgroundColor)].sort(
          (a, b) => a - b,
        );
        return (high! + 0.05) / (low! + 0.05);
      });

    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await expect(pageInitials(page)).toHaveText("AD");
      await expect(headerInitials(page)).toHaveText("AD");
      expect(await contrast(), colorScheme).toBeGreaterThanOrEqual(4.5);
    }

    await choose(page, await photo(page, small));
    await expect(pageImage(page)).toBeVisible();
    await page.route("**/api/v1/cuenta/avatar?*", (route) => route.abort());
    await page.reload();
    await expect(pageInitials(page)).toHaveText("AD");
    await expect(headerInitials(page)).toHaveText("AD");
  });

  test("Imagen ilegible: no se envía nada, se explica y se conserva el anterior", async ({
    page,
    baseURL,
  }) => {
    await settings(page, baseURL!);
    await choose(page, await photo(page, small));
    const before = await headerImage(page).getAttribute("src");
    let sent = 0;
    page.on("request", (request) => {
      if (request.method() === "PUT") sent++;
    });

    await fileInput(page).setInputFiles(file(Buffer.from("no es una imagen"), "foto.heic", "image/heic"));
    await expect(main(page).getByRole("alert")).toContainText("No se puede leer esa imagen");

    const huge = Buffer.alloc(25 * 1024 * 1024 + 1);
    await fileInput(page).setInputFiles(file(huge));
    await expect(main(page).getByRole("alert")).toContainText("25 MB");

    expect(sent).toBe(0);
    await expect(headerImage(page)).toHaveAttribute("src", before!);
  });

  test("Fallo al guardar el avatar: se ve el motivo, se conserva el anterior y se reintenta", async ({
    page,
    baseURL,
  }) => {
    await settings(page, baseURL!);
    await choose(page, await photo(page, small));
    const before = await headerImage(page).getAttribute("src");
    await page.route("**/api/v1/cuenta/avatar", (route) =>
      route.fulfill(failure("No se ha podido guardar")),
    );
    const other = await photo(page, { ...small, stripes: [[BLUE, 1]] });

    await fileInput(page).setInputFiles(file(other));

    await expect(main(page).getByRole("alert")).toContainText("No se ha podido guardar");
    await expect(headerImage(page)).toHaveAttribute("src", before!);
    await page.unroute("**/api/v1/cuenta/avatar");
    // El mismo archivo se puede volver a elegir.
    await choose(page, other);
    await expect(headerImage(page)).not.toHaveAttribute("src", before!);
  });
});

test.describe("Información de la aplicación", () => {
  test("Acerca de en la configuración: presentación, versión y documentación", async ({
    page,
    baseURL,
  }) => {
    await settings(page, baseURL!);
    const health = await (await page.request.get("/api/v1/health")).json();

    await expect(about(page)).toContainText("aplicación libre y autoalojada");
    await expect(about(page)).toContainText(`Versión: ${health.version}`);
    await expect(about(page).getByRole("link", { name: "Documentación de la API" })).toHaveAttribute(
      "href",
      "/api/v1/docs",
    );
    await expect(main(page).getByRole("heading", { level: 2 })).toHaveText([
      "Perfil",
      "Rutas",
      "Contraseña",
      "Acerca de",
    ]);
    await expect(banner(page).getByRole("link", { name: "Acerca de" })).toHaveCount(0);
  });

  test("Versión no disponible: la sección lo indica y el resto se ve igual", async ({
    page,
    baseURL,
  }) => {
    await page.route("**/api/v1/health", (route) => route.abort());

    await settings(page, baseURL!);

    await expect(about(page)).toContainText("Versión: no disponible");
    await expect(about(page)).toContainText("sierra de Tolocha");
    await expect(about(page).getByRole("link", { name: "Documentación de la API" })).toBeVisible();
    await expect(page.getByLabel("Nombre", { exact: true })).toBeVisible();
  });

  test("Documentación desde la portada: hay enlace a ella y ninguno a «Acerca de»", async ({
    page,
  }) => {
    await page.goto("/");

    await expect(main(page).getByRole("link", { name: "Documentación de la API" })).toHaveAttribute(
      "href",
      "/api/v1/docs",
    );
    await expect(page.getByRole("link", { name: "Acerca de" })).toHaveCount(0);
  });
});

test.describe("Direcciones anteriores", () => {
  test("Dirección anterior de la cuenta: con sesión o entrando después, «Configuración»", async ({
    page,
    baseURL,
  }) => {
    const person = await createPerson(baseURL!);

    await page.goto("/cuenta");
    await expect(h1(page)).toHaveText("Entrar");
    await expect(page).toHaveURL(/volver=%2Fconfiguracion$/);
    await page.getByLabel("Correo").fill(person.email);
    await page.getByLabel("Contraseña", { exact: true }).fill(PASSWORD);
    await main(page).getByRole("button", { name: "Entrar" }).click();
    await expect(h1(page)).toHaveText("Configuración");
    await expect(page).toHaveURL(`${baseURL}/configuracion`);

    await page.goto("/cuenta");
    await expect(h1(page)).toHaveText("Configuración");
    await expect(page).toHaveURL(`${baseURL}/configuracion`);
  });

  test("Dirección anterior de «Acerca de»: la sección con sesión y la portada sin ella", async ({
    page,
    baseURL,
  }) => {
    await page.goto("/acerca");
    await expect(h1(page)).toHaveText(WELCOME);
    await expect(page).toHaveURL(`${baseURL}/`);

    await newPerson(page, baseURL!);
    await page.setViewportSize({ width: 800, height: 500 });
    await page.goto("/acerca");

    await expect(page).toHaveURL(`${baseURL}/configuracion#acerca`);
    const title = main(page).getByRole("heading", { name: "Acerca de" });
    await expect(title).toBeFocused();
    await expect(title).toBeInViewport();
  });

  test("Volver atrás desde una dirección anterior: se ve la página de la que se venía", async ({
    page,
    baseURL,
  }) => {
    const back = async (from: string, old: string, title: string | RegExp) => {
      await page.goto(from);
      await expect(h1(page)).toHaveText(title);
      await page.goto(old);
      await expect(h1(page)).not.toHaveText(title);
      await page.goBack();
      await expect(h1(page)).toHaveText(title);
      await expect(page).toHaveURL(`${baseURL}${from}`);
    };
    await back("/no-existe", "/acerca", "Página no encontrada");

    await newPerson(page, baseURL!);
    await back("/rutas", "/acerca", "Rutas");
    await back("/importar", "/cuenta", /Importar/);
  });
});
