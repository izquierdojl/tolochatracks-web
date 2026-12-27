import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures.ts";

const theme = (page: Page) => page.locator("html");

test.describe("Identidad de Tolocha", () => {
  test("Página de inicio: nombre, emblema, sierra y presentación en español", async ({ page }) => {
    await page.goto("/");

    await expect(page).toHaveTitle("TolochaTracks");
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
    await expect(page.getByRole("banner").getByText("TolochaTracks")).toBeVisible();
    await expect(page.getByRole("img", { name: "Emblema de TolochaTracks" })).toBeVisible();
    await expect(page.getByRole("img", { name: /sierra de Tolocha/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Archiva y analiza tus rutas" })).toBeVisible();
  });

  test("Sin recursos de terceros: todo sale del mismo origen", async ({ page, baseURL }) => {
    const foreign: string[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.protocol !== "data:" && url.origin !== baseURL) foreign.push(request.url());
    });

    await page.goto("/", { waitUntil: "networkidle" });

    expect(foreign).toEqual([]);
  });
});

test.describe("Tema claro y oscuro", () => {
  test("Primera visita: usa el tema del sistema", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");
    await expect(theme(page)).toHaveAttribute("data-theme", "dark");
    await expect(page.getByRole("radio", { name: "Sistema" })).toBeChecked();

    await page.emulateMedia({ colorScheme: "light" });
    await expect(theme(page)).toHaveAttribute("data-theme", "light");
  });

  test("Cambiar de tema: sin recargar y se conserva en la siguiente visita", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    await page.evaluate(() => Object.assign(window, { sinRecargar: true }));

    await page.getByTitle("Oscuro").click();

    await expect(theme(page)).toHaveAttribute("data-theme", "dark");
    expect(await page.evaluate(() => "sinRecargar" in window)).toBe(true);
    await page.reload();
    await expect(theme(page)).toHaveAttribute("data-theme", "dark");
    await expect(page.getByRole("radio", { name: "Oscuro" })).toBeChecked();
  });

  test("Almacenamiento no disponible: aplica el tema sin mostrar errores", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new DOMException("bloqueado", "SecurityError");
        },
      });
    });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");

    await page.getByTitle("Oscuro").click();

    await expect(theme(page)).toHaveAttribute("data-theme", "dark");
    await expect(page.getByRole("alert")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

const hasHorizontalScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);

test.describe("Adaptación a la pantalla", () => {
  for (const [scenario, width] of [
    ["Pantalla de móvil", 360],
    ["Pantalla de escritorio", 1280],
  ] as const) {
    test(`${scenario}: navegación accesible a ${width} px sin desplazamiento horizontal`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      for (const path of ["/", "/acerca", "/no-existe"]) {
        await page.goto(path);
        const nav = page.getByRole("navigation", { name: "Principal" });
        await expect(nav.getByRole("link", { name: "Inicio" })).toBeInViewport({ ratio: 1 });
        await expect(nav.getByRole("link", { name: "Acerca de" })).toBeInViewport({ ratio: 1 });
        await expect(page.getByTitle("Oscuro")).toBeInViewport({ ratio: 1 });
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        expect(await hasHorizontalScroll(page)).toBe(false);
      }
      if (width === 1280) {
        await page.goto("/");
        const main = await page.getByRole("main").boundingBox();
        expect(main?.width).toBeGreaterThan(1000);
      }
    });
  }
});

test.describe("Accesibilidad básica", () => {
  test("Uso con teclado: foco visible en los controles y salto al contenido", async ({ page }) => {
    // React pinta después de la carga: sin esperar, el Tab puede llegar antes.
    const open = async () => {
      await page.goto("/acerca");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    };
    await open();
    const outline = () =>
      page.evaluate(() => {
        const el = document.activeElement as HTMLElement;
        // En el selector de tema el foco lo dibuja la etiqueta del botón de radio.
        const target = el.matches("input") ? el.parentElement! : el;
        return getComputedStyle(target).outlineStyle;
      });
    const press = async (key: string) => {
      await page.keyboard.press(key);
      expect(await outline()).not.toBe("none");
    };
    const main = page.getByRole("main");

    await press("Tab");
    await expect(page.getByRole("link", { name: "Saltar al contenido principal" })).toBeFocused();
    await press("Tab");
    await expect(page.getByRole("link", { name: "Inicio" })).toBeFocused();
    await press("Tab");
    await expect(page.getByRole("link", { name: "Acerca de" })).toBeFocused();
    await press("Tab");
    await expect(page.getByRole("radio", { name: "Sistema" })).toBeFocused();
    await press("ArrowLeft");
    await expect(page.getByRole("radio", { name: "Oscuro" })).toBeChecked();
    await press("Tab");
    await expect(page.getByRole("link", { name: "Entrar" })).toBeFocused();
    await press("Tab");
    await expect(main.getByRole("link", { name: "Documentación de la API" })).toBeFocused();

    await open();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Saltar al contenido principal" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(main).toBeFocused();
  });
});

test.describe("Navegación por direcciones", () => {
  test("Recargar una página: vuelve a verse la misma", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Acerca de" }).click();
    await page.reload();

    await expect(page).toHaveURL(/\/acerca$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Acerca de TolochaTracks");
  });

  test("Página inexistente: aviso en español con enlace al inicio", async ({ page }) => {
    await page.goto("/esto/no/existe");

    await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
    await page.getByRole("link", { name: "Volver al inicio" }).click();
    await expect(page.getByRole("heading", { name: "Archiva y analiza tus rutas" })).toBeVisible();
  });
});

test.describe("Servicio no disponible", () => {
  const notice = (page: Page) => page.getByRole("alert");

  test("Servicio disponible: no se muestra ningún aviso", async ({ page }) => {
    const health = page.waitForResponse("**/api/v1/health");
    await page.goto("/");
    await (await health).finished();
    await page.waitForTimeout(250);

    await expect(notice(page)).toHaveCount(0);
  });

  for (const [name, mock, text] of [
    ["sin conexión", null, "No se puede conectar con el servicio."],
    ["degradado", { status: 503, json: { status: "degraded" } }, "El servicio está degradado"],
  ] as const) {
    test(`API sin respuesta (${name}): aviso con «Reintentar» y la estructura visible`, async ({
      page,
    }) => {
      await page.route("**/api/v1/health", (route) =>
        mock ? route.fulfill(mock) : route.abort(),
      );
      await page.goto("/");

      await expect(notice(page)).toContainText(text);
      await expect(notice(page).getByRole("button", { name: "Reintentar" })).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Principal" })).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    });
  }

  test("Recuperación: al pulsar «Reintentar» desaparece el aviso sin recargar", async ({ page }) => {
    let down = true;
    await page.route("**/api/v1/health", (route) => (down ? route.abort() : route.continue()));
    await page.goto("/");
    await expect(notice(page)).toBeVisible();
    await page.evaluate(() => Object.assign(window, { sinRecargar: true }));

    down = false;
    const retried = page.waitForResponse("**/api/v1/health");
    await page.getByRole("button", { name: "Reintentar" }).click();
    await (await retried).finished();
    await page.waitForTimeout(250);

    await expect(notice(page)).toHaveCount(0);
    expect(await page.evaluate(() => "sinRecargar" in window)).toBe(true);
  });
});
