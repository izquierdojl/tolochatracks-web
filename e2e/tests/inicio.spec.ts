import { createPerson, fillLogin, PASSWORD, signIn } from "./accounts.ts";
import { expect, test } from "./fixtures.ts";
import { newPerson, track, uploadTracks } from "./rutas.ts";

const WELCOME = "Archiva y analiza tus rutas";

test.describe("Inicio según la sesión", () => {
  test("Inicio con sesión: se ve el panel sin pasar por la presentación", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    await page.addInitScript((welcome) => {
      new MutationObserver(() => {
        if (document.body?.textContent?.includes(welcome))
          Object.assign(window, { seen: true });
      }).observe(document, { subtree: true, childList: true });
    }, WELCOME);

    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Panel");
    expect(await page.evaluate(() => "seen" in window)).toBe(false);
  });

  test("Cerrar sesión desde el panel: la presentación sin datos de la cuenta", async ({
    page,
    baseURL,
  }) => {
    const person = await newPerson(page, baseURL!);
    await uploadTracks(page, [track(0, "running", "Recorrido propio")]);
    await page.goto("/");
    await expect(page.getByRole("main")).toContainText("Recorrido propio");

    await page.getByRole("button", { name: "Cerrar sesión" }).click();

    await expect(page.getByRole("heading", { level: 1 })).toHaveText(WELCOME);
    for (const text of ["Recorrido propio", person.name]) {
      await expect(page.locator("body")).not.toContainText(text);
    }
  });

  test("Inicio con la contraseña temporal: pide cambiarla y después muestra el panel", async ({
    page,
    baseURL,
  }) => {
    const person = await createPerson(baseURL!, { temporary: true });
    await signIn(page, person);

    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Elige una contraseña nueva",
    );
    await page.getByLabel("Contraseña actual").fill(person.password);
    await page.getByLabel("Contraseña nueva").fill(PASSWORD);
    await page
      .getByRole("main")
      .getByRole("button", { name: /contraseña/i })
      .click();
    await expect(page).toHaveURL(`${baseURL}/`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Panel");
  });

  test("Inicio sin poder comprobar la sesión: presentación, aviso y luego el panel", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    await page.route("**/api/v1/**", (route) => route.abort());

    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1 })).toHaveText(WELCOME);
    const notice = page.getByRole("alert");
    await expect(notice).toContainText("No se puede conectar con el servicio.");
    await page.unroute("**/api/v1/**");
    await notice.getByRole("button", { name: "Reintentar" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Panel");
  });

  test("Falla solo la consulta de la sesión: presentación con «Reintentar» y luego el panel", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    // Fuera de la página de la cuenta: sus peticiones en curso no se cuentan.
    await page.goto("about:blank");
    // El servicio responde después de que falle la sesión: la app vuelve a
    // preguntar sola una vez. Hay que esperarlo antes de dejar pasar la consulta.
    let failures = 0;
    await page.route("**/api/v1/sesion", async (route) => {
      await route.abort();
      failures += 1;
    });
    await page.route("**/api/v1/health", async (route) => {
      await expect.poll(() => failures).toBeGreaterThan(0);
      await route.continue();
    });

    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1 })).toHaveText(WELCOME);
    await expect.poll(() => failures).toBe(2);
    const alert = page.getByRole("alert");
    await expect(alert).toContainText("No se puede comprobar la sesión.");
    await page.unroute("**/api/v1/sesion");
    await alert.getByRole("button", { name: "Reintentar" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Panel");
  });

  test("la presentación no descarga las gráficas", async ({ page }) => {
    const scripts: Promise<string>[] = [];
    page.on("response", (response) => {
      if (response.url().endsWith(".js")) scripts.push(response.text());
    });

    await page.goto("/", { waitUntil: "networkidle" });

    expect(scripts.length).toBeGreaterThan(0);
    for (const script of await Promise.all(scripts))
      expect(script).not.toContain("recharts");
  });
});

test.describe("Páginas privadas", () => {
  test("la sesión caducada en otro periodo vuelve a la misma dirección", async ({
    page,
    context,
    baseURL,
  }) => {
    const person = await newPerson(page, baseURL!);
    await uploadTracks(page, [track(0)]);
    await page.goto("/");
    // Con el panel ya cargado: una petición aún sin enviar saldría sin sesión y
    // pediría entrar antes del clic. Los récords son lo último que aparece.
    const records = page.getByRole("region", { name: "Récords de siempre" });
    await expect(records.getByRole("link").first()).toBeVisible();
    await context.clearCookies();

    // Sin `check`: el botón desaparece en cuanto se pide entrar.
    await page.getByRole("radio", { name: "Año" }).click();

    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Entrar");
    await fillLogin(page, person.email, person.password);
    await expect(page).toHaveURL(`${baseURL}/?periodo=anual`);
    await expect(page.getByRole("radio", { name: "Año" })).toBeChecked();
  });
});
