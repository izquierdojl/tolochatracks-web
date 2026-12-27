import type { Locator, Page } from "@playwright/test";
import {
  createPerson,
  fillLogin,
  PASSWORD,
  signIn,
  signOut,
  testAdmin,
  uniqueEmail,
  userMenu,
} from "./accounts.ts";
import { expect, test } from "./fixtures.ts";

const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });
const nav = (page: Page) => page.getByRole("navigation", { name: "Principal" });
const item = (page: Page, email: string) => page.getByRole("listitem").filter({ hasText: email });
const hasHorizontalScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);

test.describe("Páginas privadas", () => {
  test("Dirección privada sin sesión: pide entrar y después muestra la página pedida", async ({
    page,
    baseURL,
  }) => {
    const person = await createPerson(baseURL!);

    await page.goto("/configuracion");
    await expect(heading(page, "Entrar")).toBeVisible();
    await expect(page.getByText("Tu sesión ha caducado")).toHaveCount(0);
    await fillLogin(page, person.email, person.password);

    await expect(page).toHaveURL(/\/configuracion$/);
    await expect(heading(page, "Configuración")).toBeVisible();
  });

  test("Entrar sin destino: desde la portada se va al panel", async ({ page, baseURL }) => {
    const person = await createPerson(baseURL!);

    await page.goto("/");
    await page.getByRole("banner").getByRole("link", { name: "Entrar" }).click();
    await fillLogin(page, person.email, person.password);

    await expect(heading(page, "Panel")).toBeVisible();
    await expect(page).toHaveURL(`${baseURL}/`);
  });

  test("Destino externo: tras entrar se va al panel", async ({ page, baseURL }) => {
    const person = await createPerson(baseURL!);

    await page.goto("/acceso?volver=https%3A%2F%2Fotro.example%2Fruta");
    await fillLogin(page, person.email, person.password);

    await expect(heading(page, "Panel")).toBeVisible();
    await expect(page).toHaveURL(`${baseURL}/`);
  });

  test("Sesión ya iniciada: la pantalla de acceso lleva al panel", async ({ page, baseURL }) => {
    await signIn(page, await createPerson(baseURL!));

    await page.goto("/acceso");

    await expect(heading(page, "Panel")).toBeVisible();
    await expect(page).toHaveURL(`${baseURL}/`);
  });

  test("sin sesión se ven la portada, el acceso y la página inexistente", async ({
    page,
  }) => {
    for (const [path, title] of [
      ["/", "Archiva y analiza tus rutas"],
      ["/acceso", "Entrar"],
      ["/no-existe", "Página no encontrada"],
    ] as const) {
      await page.goto(path);
      await expect(heading(page, title)).toBeVisible();
      await expect(page.getByRole("banner").getByRole("link", { name: "Entrar" })).toBeVisible();
      await expect(userMenu(page)).toHaveCount(0);
    }
    for (const path of ["/cambiar-clave", "/configuracion", "/administracion/cuentas"]) {
      await page.goto(path);
      await expect(heading(page, "Entrar")).toBeVisible();
    }
  });
});

test.describe("Sesión caducada", () => {
  test("Caduca durante el uso: avisa, pide entrar y vuelve a la página", async ({
    page,
    context,
    baseURL,
  }) => {
    const person = await createPerson(baseURL!);
    await signIn(page, person);
    await page.goto("/configuracion");
    await expect(heading(page, "Configuración")).toBeVisible();
    await context.clearCookies();

    await page.getByRole("button", { name: "Guardar datos" }).click();

    await expect(heading(page, "Entrar")).toBeVisible();
    await expect(page.getByText("Tu sesión ha caducado")).toBeVisible();
    await expect(page.getByText(person.email)).toHaveCount(0);
    await fillLogin(page, person.email, person.password);
    await expect(heading(page, "Configuración")).toBeVisible();
    await expect(page).toHaveURL(/\/configuracion$/);
  });

  test("Cambio de cuenta: la segunda persona no ve en ningún momento datos de la primera", async ({
    page,
    context,
    baseURL,
  }) => {
    const first = await createPerson(baseURL!, { role: "administrador" });
    const second = await createPerson(baseURL!);
    await signIn(page, first);
    await page.goto("/administracion/cuentas");
    await expect(item(page, first.email)).toBeVisible();

    // Con la sesión caducada se entra sin recargar la web: nada debe quedar en memoria.
    await context.clearCookies();
    await page.getByRole("button", { name: "Nueva cuenta" }).click();
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(heading(page, "Entrar")).toBeVisible();
    await page.evaluate((secrets) => {
      const check = () => {
        if (secrets.some((secret) => document.body.textContent?.includes(secret))) {
          Object.assign(window, { seen: true });
        }
      };
      new MutationObserver(check).observe(document.body, { subtree: true, childList: true });
    }, [first.email, first.name]);
    await fillLogin(page, second.email, second.password);
    await expect(heading(page, "Sin permiso")).toBeVisible();
    await userMenu(page).click();
    await page.getByRole("link", { name: "Configuración" }).click();
    await expect(page.getByLabel("Nombre")).toHaveValue(second.name);
    expect(await page.evaluate(() => "seen" in window)).toBe(false);

    // Y al cerrar la sesión desde la cabecera.
    await signOut(page);
    await expect(page.getByRole("banner").getByRole("link", { name: "Entrar" })).toBeVisible();
    await signIn(page, first);
    await expect(page.getByRole("banner")).not.toContainText(second.name);
  });
});

test.describe("Navegación según la cuenta", () => {
  test("Persona sin permisos: sin enlace y la gestión le indica que no puede", async ({
    page,
    baseURL,
  }) => {
    const person = await createPerson(baseURL!);
    await signIn(page, person);

    await userMenu(page).click();
    const banner = page.getByRole("banner");
    await expect(banner).toContainText(person.name);
    await expect(banner).toContainText(person.email);
    await expect(page.getByRole("link", { name: "Configuración" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Cerrar sesión" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Cuentas" })).toHaveCount(0);
    await page.goto("/administracion/cuentas");
    await expect(page.getByText("No tienes permiso para ver esta página.")).toBeVisible();
  });

  test("Administrador: ve el enlace y accede a la gestión de cuentas", async ({ page }) => {
    await signIn(page, testAdmin);

    await expect(nav(page).getByRole("link", { name: "Cuentas" })).toHaveCount(0);
    await userMenu(page).click();
    await page.getByRole("link", { name: "Cuentas" }).click();

    await expect(heading(page, "Gestión de cuentas")).toBeVisible();
    await expect(item(page, testAdmin.email)).toBeVisible();
  });

  test("Navegación en el móvil: a 360 px se alcanza todo sin desplazamiento horizontal", async ({
    page,
    baseURL,
  }) => {
    const admin = await createPerson(baseURL!, {
      role: "administrador",
      name: "Administradora-con-un-nombre-muy-largo-sin-espacios-de-la-sierra-de-Tolocha",
    });
    await page.setViewportSize({ width: 360, height: 740 });
    await signIn(page, admin);
    const inside = async (locator: Locator) => {
      await locator.scrollIntoViewIfNeeded();
      await expect(locator).toBeInViewport({ ratio: 1 });
    };

    for (const path of ["/", "/rutas", "/configuracion", "/administracion/cuentas"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      for (const name of ["Inicio", "Rutas", "Importar"]) {
        await inside(nav(page).getByRole("link", { name, exact: true }));
      }
      await userMenu(page).click();
      for (const name of ["Configuración", "Cuentas"]) {
        await inside(page.getByRole("banner").getByRole("link", { name }));
      }
      await inside(page.getByRole("button", { name: "Cerrar sesión" }));
      expect(await hasHorizontalScroll(page), path).toBe(false);
      await page.keyboard.press("Escape");
    }
    for (const name of ["Cambiar correo", "Quitar administrador", "Desactivar", "Eliminar"]) {
      await inside(item(page, testAdmin.email).getByRole("button", { name }));
    }
    await item(page, testAdmin.email).getByRole("button", { name: "Eliminar" }).click();
    await inside(page.getByRole("button", { name: "Cancelar" }));
    expect(await hasHorizontalScroll(page)).toBe(false);
  });
});

test.describe("Pantalla de acceso", () => {
  test("Acceso rechazado: anuncia el motivo y los minutos, y conserva el correo", async ({
    page,
  }) => {
    const email = uniqueEmail();
    await page.goto("/acceso");
    await expect(page.getByLabel("Mantener la sesión iniciada")).not.toBeChecked();
    await expect(page.getByLabel("Correo")).toHaveAttribute("autocomplete", "username");
    await expect(page.getByLabel("Contraseña", { exact: true })).toHaveAttribute(
      "autocomplete",
      "current-password",
    );

    await fillLogin(page, email, "no-es-la-contraseña");
    await expect(page.getByRole("alert")).toHaveText("Correo o contraseña incorrectos");
    await expect(page.getByLabel("Correo")).toHaveValue(email);

    const submit = page.getByRole("main").getByRole("button", { name: "Entrar" });
    for (let i = 0; i < 5; i++) {
      const answered = page.waitForResponse("**/api/v1/sesion");
      await submit.click();
      await answered;
    }
    await expect(page.getByRole("alert")).toContainText("15 minutos");
    await expect(page.getByLabel("Correo")).toHaveValue(email);
  });

  test("Contraseña temporal: solo se puede elegir otra y después continúa a la pedida", async ({
    page,
    baseURL,
  }) => {
    const person = await createPerson(baseURL!, { temporary: true });
    await page.goto("/configuracion");
    await fillLogin(page, person.email, person.password);

    await expect(heading(page, "Elige una contraseña nueva")).toBeVisible();
    for (const path of ["/configuracion", "/administracion/cuentas"]) {
      await page.goto(path);
      await expect(heading(page, "Elige una contraseña nueva")).toBeVisible();
    }
    await page.goto("/cambiar-clave?volver=%2Fconfiguracion");
    await page.getByLabel("Contraseña actual").fill(person.password);
    await page.getByLabel("Contraseña nueva").fill(PASSWORD);
    await page.getByRole("button", { name: "Cambiar contraseña" }).click();

    await expect(heading(page, "Configuración")).toBeVisible();
    await expect(page).toHaveURL(/\/configuracion$/);
  });

  test("Conexión sin cifrar: explica el motivo y remite a la guía", async ({ page }) => {
    await page.route("**/api/v1/sesion", (route) =>
      route.request().method() === "POST"
        ? route.fulfill({
            status: 403,
            json: {
              error: { code: "HTTPS_REQUIRED", message: "Se necesita HTTPS.", details: [] },
            },
          })
        : route.continue(),
    );
    await page.goto("/acceso");

    await fillLogin(page, "ana@example.org", PASSWORD);

    await expect(page.getByRole("alert")).toContainText("Se necesita HTTPS.");
    await expect(page.getByRole("link", { name: /guía de instalación/ })).toHaveAttribute(
      "href",
      /docs\/instalacion\.md$/,
    );
    await expect(page.getByLabel("Correo")).toHaveValue("ana@example.org");
  });
});

test.describe("Gestión de cuentas en la web", () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, testAdmin);
    await page.goto("/administracion/cuentas");
  });

  test("Crear una cuenta: la temporal se muestra una vez y al cerrar ya no aparece", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const email = uniqueEmail();
    await page.getByRole("button", { name: "Nueva cuenta" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Correo").fill(email);
    await dialog.getByLabel("Nombre").fill("Carla");
    await dialog.getByRole("button", { name: "Crear cuenta" }).click();

    await expect(dialog).toContainText("No volverá a mostrarse");
    const password = await dialog.locator("code").innerText();
    expect(password).toMatch(/^([a-z0-9]{4}-){3}[a-z0-9]{4}$/);
    await dialog.getByRole("button", { name: "Copiar" }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(password);
    await dialog.getByRole("button", { name: "Cerrar", exact: true }).click();

    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(item(page, email)).toContainText("Cambio de contraseña pendiente");
    expect(await page.content()).not.toContain(password);
  });

  test("Eliminar una cuenta: exige escribir el correo y avisa de que es definitivo", async ({
    page,
    baseURL,
  }) => {
    const person = await createPerson(baseURL!);
    await page.reload();
    await item(page, person.email).getByRole("button", { name: "Eliminar" }).click();
    const dialog = page.getByRole("dialog");
    const confirm = dialog.getByRole("button", { name: "Eliminar definitivamente" });

    await expect(dialog).toContainText("Es definitivo");
    await expect(confirm).toBeDisabled();
    await dialog.getByLabel("Correo de la cuenta").fill(person.email.slice(0, -1));
    await expect(confirm).toBeDisabled();
    await dialog.getByLabel("Correo de la cuenta").fill(person.email.toUpperCase());
    await confirm.click();

    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(item(page, person.email)).toHaveCount(0);
  });

  test("Cuenta propia en el listado: no ofrece lo que no puede aplicarse a sí mismo", async ({
    page,
  }) => {
    const own = item(page, testAdmin.email);

    await expect(own).toContainText("Tu cuenta");
    await expect(own.getByRole("button")).toHaveText(["Cambiar correo"]);
  });

  test("Estados de la página: indica la carga y, si falla, ofrece reintentar", async ({ page }) => {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    let failing = true;
    await page.route("**/api/v1/cuentas", async (route) => {
      if (!failing) return route.continue();
      await held;
      await route.fulfill({
        status: 500,
        json: { error: { code: "INTERNAL_ERROR", message: "Error", details: [] } },
      });
    });
    await page.reload();

    await expect(page.getByRole("status").filter({ hasText: "Cargando" })).toBeVisible();
    release();
    await expect(page.getByRole("alert")).toContainText("No se han podido cargar las cuentas.");
    failing = false;
    await page.getByRole("button", { name: "Reintentar" }).click();
    await expect(item(page, testAdmin.email)).toBeVisible();
  });

  test("permite cambiar el correo, el rol y el estado, y asignar una temporal", async ({
    page,
    baseURL,
  }) => {
    const person = await createPerson(baseURL!);
    await page.reload();
    const dialog = page.getByRole("dialog");
    const act = async (email: string, button: string, confirm: string) => {
      await item(page, email).getByRole("button", { name: button }).click();
      await dialog.getByRole("button", { name: confirm }).click();
    };

    await act(person.email, "Hacer administrador", "Confirmar");
    await expect(item(page, person.email)).toContainText("Administrador");
    await act(person.email, "Quitar administrador", "Confirmar");
    await expect(item(page, person.email)).toContainText("Persona");
    await act(person.email, "Desactivar", "Confirmar");
    await expect(item(page, person.email)).toContainText("Desactivada");
    await act(person.email, "Reactivar", "Confirmar");
    await expect(item(page, person.email)).toContainText("Persona · Activa");

    await act(person.email, "Contraseña temporal", "Generar");
    await expect(dialog.locator("code")).toHaveText(/^([a-z0-9]{4}-){3}[a-z0-9]{4}$/);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);

    await item(page, person.email).getByRole("button", { name: "Cambiar correo" }).click();
    await dialog.getByLabel("Correo nuevo").fill(testAdmin.email);
    await dialog.getByRole("button", { name: "Guardar" }).click();
    await expect(dialog.getByLabel("Correo nuevo")).toHaveAccessibleDescription("Ya está en uso");
    const email = uniqueEmail();
    await dialog.getByLabel("Correo nuevo").fill(email);
    await dialog.getByRole("button", { name: "Guardar" }).click();
    await expect(item(page, email)).toBeVisible();
  });
});

test.describe("Página de configuración", () => {
  test("Guardar los datos: confirma y la navegación muestra el nombre sin recargar", async ({
    page,
    baseURL,
  }) => {
    const person = await createPerson(baseURL!);
    await signIn(page, person);
    await userMenu(page).click();
    await page.getByRole("link", { name: "Configuración" }).click();
    await page.evaluate(() => Object.assign(window, { sinRecargar: true }));
    await expect(page.getByRole("main").getByText(person.email)).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Correo" })).toHaveCount(0);

    await page.getByLabel("Nombre").fill("Ana del Pinar");
    await page.getByLabel("Zona horaria").selectOption("Atlantic/Canary");
    await page.getByRole("button", { name: "Guardar datos" }).click();

    await expect(page.getByRole("status")).toHaveText("Cambios guardados.");
    await expect(userMenu(page)).toHaveAccessibleName("Menú de usuario: Ana del Pinar");
    await expect(page.getByRole("banner")).toContainText("Ana del Pinar");
    expect(await page.evaluate(() => "sinRecargar" in window)).toBe(true);
    await page.reload();
    await expect(page.getByLabel("Zona horaria")).toHaveValue("Atlantic/Canary");
  });

  test("Uso con teclado de los formularios: acceso, configuración y gestión con el foco visible", async ({
    page,
    baseURL,
  }) => {
    const admin = await createPerson(baseURL!, { role: "administrador" });
    const focusVisible = () =>
      page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle !== "none");
    /** Avanza con el tabulador hasta el control, comprobando que el foco se ve. */
    const tabTo = async (target: Locator) => {
      for (let i = 0; i < 500; i++) {
        if (await target.evaluate((el) => el === document.activeElement)) {
          expect(await focusVisible()).toBe(true);
          return;
        }
        await page.keyboard.press("Tab");
      }
      throw new Error(`No se alcanza con el tabulador: ${target}`);
    };
    const type = async (target: Locator, text: string) => {
      await tabTo(target);
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.type(text);
    };

    // Acceso.
    await page.goto("/acceso");
    await expect(heading(page, "Entrar")).toBeVisible();
    await type(page.getByLabel("Correo"), admin.email);
    await type(page.getByLabel("Contraseña", { exact: true }), admin.password);
    await tabTo(page.getByLabel("Mantener la sesión iniciada"));
    await page.keyboard.press("Space");
    await page.keyboard.press("Enter");
    await expect(userMenu(page)).toBeVisible();

    // Configuración, con un error asociado a su campo.
    await page.goto("/configuracion");
    await type(page.getByLabel("Nombre"), " ");
    await page.keyboard.press("Enter");
    await expect(page.getByLabel("Nombre")).toHaveAccessibleDescription("No puede estar vacío");
    await expect(page.getByLabel("Nombre")).toHaveAttribute("aria-invalid", "true");
    await type(page.getByLabel("Nombre"), "Teclado");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status")).toHaveText("Cambios guardados.");
    await type(page.getByLabel("Contraseña actual"), admin.password);
    await type(page.getByLabel("Contraseña nueva"), "corta");
    await page.keyboard.press("Enter");
    await expect(page.getByLabel("Contraseña nueva")).toHaveAccessibleDescription(
      /al menos 12 caracteres/,
    );
    await type(page.getByLabel("Contraseña nueva"), "carrascas-en-la-umbria");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status").filter({ hasText: "Contraseña" })).toBeVisible();
    // La vista por defecto y el avatar.
    await page.goto("/configuracion");
    await tabTo(page.getByRole("radio", { name: "Lista" }));
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("radio", { name: "Tarjetas" })).toBeChecked();
    await expect(page.getByRole("status")).toHaveText("Vista guardada.");
    // Se escucha desde antes de cargar: si no, Chromium puede perder el selector.
    const chooser = page.waitForEvent("filechooser");
    await page.goto("/configuracion");
    await tabTo(page.getByRole("button", { name: "Elegir foto" }));
    const picture = await page.screenshot({ clip: { x: 0, y: 0, width: 300, height: 300 } });
    await page.keyboard.press("Enter");
    await (await chooser).setFiles({ name: "foto.png", mimeType: "image/png", buffer: picture });
    await expect(page.getByRole("status")).toHaveText("Avatar guardado.");
    await tabTo(page.getByRole("button", { name: "Quitar" }));
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status")).toHaveText("Avatar quitado.");
    await expect(page.getByRole("button", { name: "Elegir foto" })).toBeFocused();

    // Gestión: alta y eliminación.
    await page.goto("/administracion/cuentas");
    await expect(item(page, admin.email)).toBeVisible();
    const email = uniqueEmail();
    const create = page.getByRole("button", { name: "Nueva cuenta" });
    const dialog = page.getByRole("dialog");
    await tabTo(create);
    await page.keyboard.press("Enter");
    await type(dialog.getByLabel("Correo"), email);
    await type(dialog.getByLabel("Nombre"), "Alta por teclado");
    await page.keyboard.press("Enter");
    await expect(dialog.locator("code")).toBeVisible();
    await tabTo(dialog.getByRole("button", { name: "Cerrar", exact: true }));
    await page.keyboard.press("Enter");
    await expect(dialog).toHaveCount(0);
    await expect(create).toBeFocused();
    // Con «Cancelar» el foco también vuelve al botón que abrió el diálogo.
    await page.keyboard.press("Enter");
    await tabTo(dialog.getByRole("button", { name: "Cancelar" }));
    await page.keyboard.press("Enter");
    await expect(dialog).toHaveCount(0);
    await expect(create).toBeFocused();

    const remove = item(page, email).getByRole("button", { name: "Eliminar" });
    await tabTo(remove);
    await page.keyboard.press("Enter");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(remove).toBeFocused();
    await page.keyboard.press("Enter");
    await type(dialog.getByLabel("Correo de la cuenta"), email);
    await page.keyboard.press("Enter");
    await expect(item(page, email)).toHaveCount(0);
  });
});
