import type { Page } from "@playwright/test";
import { type FakeTrack, line } from "../../apps/api/test/fixtures/tracks.ts";
import { expect, test } from "./fixtures.ts";
import { edit, review, sendToTrash, tabOnto } from "./organizar.ts";
import { at, hasHorizontalScroll, newPerson, tabTo, uploadTracks } from "./rutas.ts";

const STATISTICS = /\/api\/v1\/estadisticas(\?.*)?$/;
const RECORDS = /\/api\/v1\/estadisticas\/records/;

// La cuenta está en Europe/Madrid: en el navegador es 15 de mayo de 2026.
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-05-15T12:00:00Z"));
});

const main = (page: Page) => page.getByRole("main");
const totals = (page: Page) => page.locator('dl[aria-label="Totales"]');
const region = (page: Page, name: string) => page.getByRole("region", { name });
const chart = (page: Page) => region(page, "Evolución").locator(".recharts-wrapper");
const table = (page: Page) => region(page, "Evolución").getByRole("table");
const row = (page: Page, header: string) =>
  table(page)
    .getByRole("row")
    .filter({ has: page.getByRole("rowheader", { name: header, exact: true }) });
const activities = (page: Page) => region(page, "Reparto por actividad").getByRole("listitem");
const records = (page: Page) => region(page, "Récords de siempre");
const title = (page: Page, name: string) => page.getByRole("heading", { level: 2, name });
const activity = (page: Page) => page.getByLabel("Actividad", { exact: true });
const radio = (page: Page, name: string) => page.getByRole("radio", { name, exact: true });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

const track = (
  instant: string,
  type: string,
  name: string,
  { count = 61, speed = 2, altitude = true } = {},
): FakeTrack => {
  const points = line(count, speed, 1, at(instant));
  return {
    name,
    type,
    segments: [altitude ? points : points.map(({ at, north }) => ({ at, north }))],
  };
};

/** Tres rutas en mayo de 2026 y una en abril. */
const sample = (): FakeTrack[] => [
  track("2026-05-02T08:00:00Z", "hiking", "Senda", { count: 901 }),
  track("2026-05-09T08:00:00Z", "hiking", "Pinar", { count: 301 }),
  track("2026-05-10T08:00:00Z", "cycling", "Vuelta", { count: 121, speed: 5 }),
  track("2026-04-20T08:00:00Z", "running", "Carrera"),
];

async function open(page: Page, baseURL: string, tracks = sample(), path = "/") {
  await newPerson(page, baseURL);
  const ids = tracks.length ? await uploadTracks(page, tracks) : [];
  await page.goto(path);
  return ids;
}

test.describe("Página del panel", () => {
  test("Ver el panel: el mes actual con totales, gráfica, reparto y récords", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!);

    await expect(title(page, "Mayo de 2026")).toBeVisible();
    await expect(radio(page, "Mes")).toBeChecked();
    for (const text of ["Rutas3", "Distancia3,0 km", "Tiempo22:00", "Desnivel positivo"]) {
      await expect(totals(page)).toContainText(text);
    }
    await expect(radio(page, "Distancia")).toBeChecked();
    await expect(region(page, "Evolución")).toContainText("Distancia (km) por día");
    await expect(chart(page).locator(".recharts-bar-rectangle")).toHaveCount(3);
    await expect(activities(page)).toHaveCount(2);
    await expect(records(page).getByRole("link")).toHaveCount(3);
    await expect(records(page)).toContainText("1,80 km");
  });

  test("Cambiar de periodo: cambian las cifras y los récords siguen", async ({ page, baseURL }) => {
    await open(page, baseURL!);
    await expect(totals(page)).toContainText("Rutas3");
    const before = await records(page).innerText();
    let recordRequests = 0;
    page.on("request", (request) => {
      if (RECORDS.test(request.url())) recordRequests += 1;
    });

    await button(page, "Mes anterior").click();
    await expect(title(page, "Abril de 2026")).toBeVisible();
    await expect(totals(page)).toContainText("Rutas1");
    await expect(activities(page)).toHaveCount(1);
    await expect(chart(page).locator(".recharts-bar-rectangle")).toHaveCount(1);

    await radio(page, "Año").check();
    await expect(title(page, "2026")).toBeVisible();
    await expect(totals(page)).toContainText("Rutas4");
    await expect(region(page, "Evolución")).toContainText("por mes");
    await expect(row(page, "Mayo de 2026")).toContainText("3,0 km");
    await expect(activities(page)).toHaveCount(3);
    expect(await records(page).innerText()).toBe(before);
    expect(recordRequests).toBe(0);

    await radio(page, "Semana").check();
    // Se conserva la fecha: la semana del 1 de abril.
    await expect(title(page, "30 mar – 5 abr 2026")).toBeVisible();
    await button(page, "Semana siguiente").click();
    await expect(title(page, "6–12 abr 2026")).toBeVisible();
  });

  test("Aviso de rutas sin altitud: cuántas faltan y «—» si faltan todas", async ({
    page,
    baseURL,
  }) => {
    const nine = Array.from({ length: 9 }, (_, i) =>
      track(`2026-05-0${i + 1}T08:00:00Z`, i < 2 ? "cycling" : "hiking", `Ruta ${i}`, {
        altitude: i >= 2,
      }),
    );
    await open(page, baseURL!, nine);

    await expect(totals(page)).toContainText("2 de 9 rutas sin altitud");
    await activity(page).selectOption("bicicleta");
    await expect(totals(page)).toContainText("Desnivel positivo—2 de 2 rutas sin altitud");
  });

  test("Del récord a su ruta: valor, fecha y actividad, y se abre su detalle", async ({
    page,
    baseURL,
  }) => {
    const [longest] = await open(page, baseURL!);
    const record = records(page).getByRole("link", { name: /^Distancia/ });

    for (const text of ["1,80 km", "Senda", "2 may 2026 · 10:00", "Senderismo"]) {
      await expect(record).toContainText(text);
    }
    await record.click();

    await expect(page).toHaveURL(`${baseURL}/rutas/${longest}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Senda");
  });

  test("al borrar una ruta cambian los totales y los récords sin recargar", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!);
    await page.evaluate(() => Object.assign(window, { sinRecargar: true }));
    await records(page).getByRole("link", { name: /^Distancia/ }).click();

    await button(page, "Enviar a la papelera").click();
    await expect(page.getByRole("heading", { level: 1, name: "Rutas" })).toBeVisible();
    await page.getByRole("link", { name: "Inicio" }).click();

    await expect(totals(page)).toContainText("Rutas2");
    await expect(records(page)).not.toContainText("Senda");
    expect(await page.evaluate(() => "sinRecargar" in window)).toBe(true);
  });
});

test.describe("Gráfica del panel", () => {
  test("Elegir la cifra: metros de desnivel, con los días sin rutas a cero", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!);

    await radio(page, "Desnivel").check();

    await expect(region(page, "Evolución")).toContainText("Desnivel positivo (m) por día");
    await expect(row(page, "1 de mayo de 2026")).toContainText("0 m");
    await expect(row(page, "2 de mayo de 2026")).toContainText(/[1-9]\d* m/);
    await expect(page).toHaveURL(/cifra=desnivel/);
    await radio(page, "Rutas").check();
    await expect(row(page, "2 de mayo de 2026")).toContainText("1 ruta");
    await radio(page, "Tiempo").check();
    await expect(row(page, "2 de mayo de 2026")).toContainText("15:00");
  });

  test("Media no disponible: con «Todas» está desactivada y se explica", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!);

    await expect(radio(page, "Media")).toBeDisabled();
    await expect(radio(page, "Media")).toHaveAccessibleDescription(
      "Elige una actividad para ver la media",
    );
    await expect(main(page)).toContainText("Elige una actividad para ver la media");
  });

  test("Ritmo o velocidad: min/km en senderismo, km/h en bicicleta y huecos", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!);
    await activity(page).selectOption("senderismo");
    await radio(page, "Media").check();

    await expect(region(page, "Evolución")).toContainText("Ritmo medio (min/km) por día");
    await expect(region(page, "Evolución")).toContainText("Más arriba es más rápido");
    await expect(row(page, "2 de mayo de 2026")).toContainText("8:20 /km");
    await expect(row(page, "3 de mayo de 2026")).toContainText("—");
    await expect(chart(page).locator(".recharts-line-dot")).toHaveCount(2);
    const ticks = await chart(page).locator(".recharts-yAxis-tick-labels text").allTextContents();
    expect(ticks.length).toBeGreaterThan(1);
    expect(new Set(ticks).size).toBe(ticks.length);

    await activity(page).selectOption("bicicleta");
    await expect(region(page, "Evolución")).toContainText("Velocidad media (km/h) por día");
    await expect(row(page, "10 de mayo de 2026")).toContainText("18,0 km/h");
    await expect(chart(page).locator(".recharts-line-dot")).toHaveCount(1);
  });

  test("Volver a todas las actividades: la gráfica pasa a distancia", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!, sample(), "/?actividad=senderismo&cifra=media");
    await expect(radio(page, "Media")).toBeChecked();

    await activity(page).selectOption("");

    await expect(radio(page, "Distancia")).toBeChecked();
    await expect(region(page, "Evolución")).toContainText("Distancia (km) por día");
    await activity(page).selectOption("senderismo");
    await expect(radio(page, "Distancia")).toBeChecked();
  });
});

test.describe("Reparto en la página", () => {
  test("Comparar actividades: se ven las dos y la elegida aparece señalada", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!);

    await activity(page).selectOption("bicicleta");

    await expect(totals(page)).toContainText("Rutas1");
    await expect(totals(page)).toContainText("Velocidad media18,0 km/h");
    await expect(activities(page)).toHaveCount(2);
    const [hiking, cycling] = [activities(page).first(), activities(page).last()];
    for (const text of ["Senderismo", "80 %", "Ritmo medio8:20 /km", "Rutas2"]) {
      await expect(hiking).toContainText(text);
    }
    for (const text of ["Bicicleta", "20 %", "Velocidad media18,0 km/h", "Elegida"]) {
      await expect(cycling).toContainText(text);
    }
    await expect(cycling).toHaveAttribute("aria-current", "true");
    await expect(hiking).not.toContainText("Elegida");
  });
});

test.describe("Carga al cambiar de periodo", () => {
  test("las cifras anteriores se marcan como ocupadas hasta que llegan las nuevas", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!);
    const busy = main(page).locator("[aria-busy]");
    await expect(totals(page)).toContainText("Rutas3");
    await expect(busy).toHaveAttribute("aria-busy", "false");
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route(STATISTICS, async (route) => {
      await held;
      await route.continue();
    });

    await button(page, "Mes anterior").click();

    await expect(busy).toHaveAttribute("aria-busy", "true");
    await expect(totals(page)).toContainText("Rutas3");
    release();
    await expect(totals(page)).toContainText("Rutas1");
    await expect(busy).toHaveAttribute("aria-busy", "false");
  });
});

test.describe("Dirección del panel", () => {
  test("Recargar y volver: se conservan el año y los dos filtros", async ({ page, baseURL }) => {
    const [first] = await open(page, baseURL!);
    await edit(page, first!, { etiquetas: ["Monte"] });
    await page.reload();
    const applied = async () => {
      await expect(radio(page, "Año")).toBeChecked();
      await expect(activity(page)).toHaveValue("senderismo");
      await expect(button(page, "Quitar filtro Monte")).toBeVisible();
      await expect(totals(page)).toContainText("Rutas1");
      await expect(radio(page, "Desnivel")).toBeChecked();
    };

    await radio(page, "Año").check();
    await activity(page).selectOption("senderismo");
    await page.locator("summary").click();
    await page.getByRole("checkbox", { name: "Monte" }).check();
    await radio(page, "Desnivel").check();
    await applied();
    await expect(page).toHaveURL(/periodo=anual&actividad=senderismo&etiqueta=\d+&cifra=desnivel$/);

    await records(page).getByRole("link", { name: /^Distancia/ }).click();
    await expect(page).toHaveURL(`${baseURL}/rutas/${first}`);
    await page.goBack();
    await applied();
    await page.reload();
    await applied();
  });

  test("Dirección del panel manipulada: se ignora solo la actividad", async ({
    page,
    baseURL,
  }) => {
    const ids = await open(page, baseURL!);
    await edit(page, ids[3]!, { etiquetas: ["Monte"] });
    const tags = await (await page.request.get("/api/v1/etiquetas")).json();
    const tag = (tags as { etiquetas: { id: number }[] }).etiquetas[0]!.id;

    await page.goto(`/?actividad=volar&fecha=2026-04-01&etiqueta=${tag}&etiqueta=999999`);

    await expect(title(page, "Abril de 2026")).toBeVisible();
    await expect(activity(page)).toHaveValue("");
    await expect(button(page, "Quitar filtro Monte")).toBeVisible();
    await expect(totals(page)).toContainText("Rutas1");
    await expect(page.getByRole("alert")).toHaveCount(0);
  });
});

test.describe("Estados del panel", () => {
  test("Panel de una cuenta sin rutas: invita a importar, sin gráfica ni récords", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!, []);

    await expect(main(page)).toContainText("Todavía no tienes rutas");
    await expect(page.getByRole("link", { name: "Importar rutas" })).toBeVisible();
    await expect(region(page, "Evolución")).toHaveCount(0);
    await expect(records(page)).toHaveCount(0);
    await page.getByRole("link", { name: "Importar rutas" }).click();
    await expect(page).toHaveURL(/\/importar$/);
  });

  test("Periodo sin rutas: se indica y siguen las flechas, filtros y récords", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!);

    await button(page, "Mes siguiente").click();

    await expect(main(page)).toContainText("No hay rutas en este periodo.");
    await expect(totals(page)).toHaveCount(0);
    await expect(button(page, "Mes anterior")).toBeVisible();
    await expect(activity(page)).toBeVisible();
    await expect(records(page).getByRole("link")).toHaveCount(3);
  });

  test("Filtros del panel sin resultados: un botón los quita sin cambiar de periodo", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!, sample(), "/?fecha=2026-04-01");

    await activity(page).selectOption("senderismo");

    await expect(main(page)).toContainText("Ninguna ruta de este periodo cumple los filtros.");
    await button(page, "Quitar filtros").click();
    await expect(activity(page)).toHaveValue("");
    await expect(title(page, "Abril de 2026")).toBeVisible();
    await expect(totals(page)).toContainText("Rutas1");
  });

  for (const [name, broken, alive] of [
    ["la del periodo", STATISTICS, "records"],
    ["la de los récords", RECORDS, "totals"],
  ] as const) {
    test(`Fallo al cargar el panel: falla ${name} y la otra parte sigue`, async ({
      page,
      baseURL,
    }) => {
      await newPerson(page, baseURL!);
      await uploadTracks(page, sample());
      await page.route(broken, (route) => route.abort(), { times: 1 });

      await page.goto("/");

      await expect(page.getByRole("alert")).toContainText("No se puede conectar con el servicio");
      if (alive === "records") await expect(records(page).getByRole("link")).toHaveCount(3);
      else await expect(totals(page)).toContainText("Rutas3");
      await button(page, "Reintentar").click();
      await expect(totals(page)).toContainText("Rutas3");
      await expect(records(page).getByRole("link")).toHaveCount(3);
      await expect(page.getByRole("alert")).toHaveCount(0);
    });
  }
});

test.describe("Panel accesible", () => {
  test("Panel con teclado: periodo, filtros, cifra, gráfica y récords", async ({
    page,
    baseURL,
  }) => {
    const ids = await open(page, baseURL!);
    await expect(records(page).getByRole("link")).toHaveCount(3);

    await tabTo(page, "input[name=periodo]");
    await page.keyboard.press("ArrowRight");
    await expect(radio(page, "Año")).toBeChecked();
    await page.keyboard.press("ArrowLeft");
    await tabOnto(page, activity(page));
    await page.keyboard.press("s");
    await expect(activity(page)).toHaveValue("senderismo");
    await tabOnto(page, button(page, "Mes anterior"));
    await page.keyboard.press("Enter");
    await expect(title(page, "Abril de 2026")).toBeVisible();
    await tabOnto(page, button(page, "Mes siguiente"));
    await page.keyboard.press("Enter");
    await expect(title(page, "Mayo de 2026")).toBeVisible();
    await tabTo(page, "input[name=cifra]");
    await page.keyboard.press("ArrowRight");
    await expect(radio(page, "Tiempo")).toBeChecked();
    await expect(table(page)).toHaveAccessibleName("Tiempo activo (horas) por día");

    await tabTo(page, ".recharts-surface");
    const tooltip = region(page, "Evolución").locator(".recharts-tooltip-wrapper");
    await expect(tooltip).toContainText("1 de mayo de 2026");
    await page.keyboard.press("ArrowRight");
    await expect(tooltip).toContainText("2 de mayo de 2026");
    await expect(tooltip).toContainText("15:00");

    await tabOnto(page, records(page).getByRole("link", { name: /^Distancia/ }));
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`${baseURL}/rutas/${ids[0]}`);
  });

  test("Panel en el móvil: 31 días y nombres largos sin desplazamiento horizontal", async ({
    page,
    baseURL,
  }, testInfo) => {
    const name = "Travesía-de-las-umbrías-y-los-pinares-de-la-sierra-de-Tolocha-sin-espacios";
    const ids = await open(page, baseURL!, [
      ...sample(),
      track("2026-05-31T08:00:00Z", "hiking", name, { count: 1801 }),
    ]);
    await edit(page, ids[0]!, { etiquetas: ["Etiqueta-muy-larga-sin-espacios-de-monte"] });
    await page.setViewportSize({ width: 360, height: 740 });
    await page.reload();

    await expect(records(page)).toContainText(name);
    await page.locator("summary").click();
    for (const text of ["Rutas4", "Distancia6,6 km", "Tiempo52:00"]) {
      await expect(totals(page)).toContainText(text);
    }
    expect(await hasHorizontalScroll(page)).toBe(false);
    await expect(chart(page).locator(".recharts-bar-rectangle")).toHaveCount(4);
    await review(page, testInfo, "panel");
    await activity(page).selectOption("senderismo");
    await radio(page, "Media").check();
    await expect(region(page, "Evolución")).toContainText("Ritmo medio");
    await review(page, testInfo, "panel-media");
  });

  test("Gráfica descrita: una tabla con cada día o mes y su valor", async ({ page, baseURL }) => {
    await open(page, baseURL!);

    await expect(table(page)).toHaveAccessibleName("Distancia (km) por día");
    await expect(table(page).getByRole("rowheader")).toHaveCount(31);
    await expect(row(page, "2 de mayo de 2026")).toContainText("1,8 km");
    await radio(page, "Año").check();
    await expect(table(page).getByRole("rowheader")).toHaveCount(12);
    await expect(row(page, "Abril de 2026")).toContainText("118 m");
  });

  test("Papelera y panel: la ruta borrada deja de verse", async ({ page, baseURL }) => {
    const ids = await open(page, baseURL!);
    await sendToTrash(page, [ids[0]!]);
    await page.reload();

    await expect(totals(page)).toContainText("Rutas2");
  });
});
