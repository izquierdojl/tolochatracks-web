import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { gpxFile, jsonFile, line } from "../../apps/api/test/fixtures/tracks.ts";
import { createPerson, signIn } from "./accounts.ts";
import { expect, test } from "./fixtures.ts";
import { changingPace, hasHorizontalScroll, newPerson, tabTo, track, upload } from "./rutas.ts";

/** 30 minutos a 2 m/s: 3,6 km. */
const usual = () => jsonFile(line(1801));

async function open(page: Page, baseURL: string, file = usual()) {
  await newPerson(page, baseURL);
  const [id] = await upload(page, file);
  await page.goto(`/rutas/${id}`);
  await expect(figures(page)).toBeVisible();
  return id!;
}

const figures = (page: Page) => page.locator('dl[aria-label="Cifras"]');
const figure = (page: Page, term: string) =>
  figures(page)
    .locator("div")
    .filter({ has: page.getByText(term, { exact: true }) })
    .locator("dd");
const map = (page: Page) => page.getByRole("region", { name: "Mapa del recorrido" });
const lines = (page: Page) => map(page).locator("path.route-line");
/** Un tramo recto hacia el norte no tiene anchura: `toBeVisible` lo daría por oculto. */
async function expectDrawn(page: Page) {
  await expect(lines(page)).toHaveCount(1);
  await expect(lines(page)).not.toHaveCSS("stroke", "none");
  await expect.poll(async () => (await lines(page).boundingBox())?.height).toBeGreaterThan(50);
}
const marker = (page: Page) => map(page).locator("path.route-position");
const background = (page: Page) => page.getByLabel("Fondo del mapa");
const charts = (page: Page) => page.getByRole("region", { name: "Gráficas" });
const chart = (page: Page) => charts(page).locator("svg.recharts-surface").first();
const tooltip = (page: Page) => charts(page).locator(".recharts-tooltip-wrapper");
const splits = (page: Page) => page.getByRole("region", { name: "Parciales" });
const rows = (page: Page) => splits(page).locator("tbody tr");
const downloads = (page: Page) => page.getByRole("region", { name: "Descargas" });
const choose = (page: Page, name: string) => page.getByRole("radio", { name, exact: true }).check();
const hosts = (external: { requests: { url: () => string }[] }) => [
  ...new Set(external.requests.map((request) => new URL(request.url()).host)),
];

test.describe("Página de detalle", () => {
  test("Cifras completas: todas las de la app, con sus formatos", async ({ page, baseURL }) => {
    await open(page, baseURL!);

    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Correr");
    await expect(page.locator("header p")).toHaveText("Correr · 1 may 2026 · 10:00");
    for (const [term, value] of [
      ["Distancia", "3,60 km"],
      ["Ritmo medio", /^8:\d\d \/km$/],
      ["Tiempo activo", "30:00"],
      ["Tiempo total", "30:00"],
      ["Velocidad máxima", /^7,\d km\/h$/],
      ["Media total", /^7,\d km\/h$/],
      ["En movimiento", /^7,\d km\/h$/],
      ["Desnivel positivo", /^\+17\d m$/],
      ["Desnivel negativo", "−0 m"],
      ["Altitud mínima", "500 m"],
      ["Altitud máxima", "680 m"],
      ["Inicio", "10:00"],
      ["Fin", "10:30"],
      ["Puntos GPS", "1801"],
    ] as const) {
      await expect(figure(page, term)).toHaveText(value);
    }
  });

  test("Ruta sin altitud: desniveles y altitudes como «—»", async ({ page, baseURL }) => {
    const points = line(101).map(({ at, north }) => ({ at, north }));
    await open(page, baseURL!, jsonFile(points, { actividad: "bicicleta" }));

    for (const term of [
      "Desnivel positivo",
      "Desnivel negativo",
      "Altitud mínima",
      "Altitud máxima",
    ]) {
      await expect(figure(page, term)).toHaveText("—");
    }
    // En bicicleta, velocidad y no ritmo.
    await expect(figure(page, "Velocidad media")).toHaveText("7,1 km/h");
  });

  test("Detalle de una ruta ajena: el mismo aviso que si no existe", async ({
    page,
    baseURL,
  }) => {
    const id = await open(page, baseURL!);
    await page.context().clearCookies();
    await signIn(page, await createPerson(baseURL!));

    for (const path of [`/rutas/${id}`, "/rutas/4000000", "/rutas/no-es-un-id"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("La ruta no existe");
      await expect(page.getByRole("link", { name: "Volver al historial" })).toBeVisible();
      await expect(figures(page)).toHaveCount(0);
      await expect(downloads(page)).toHaveCount(0);
    }
    await page.getByRole("link", { name: "Volver al historial" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Rutas" })).toBeVisible();
  });

  test("Fallo al cargar el detalle: error con «Reintentar» sin perder lo cargado", async ({
    page,
    baseURL,
  }) => {
    await newPerson(page, baseURL!);
    const [id] = await upload(page, usual());
    await page.route("**/trazado", (route) => route.abort(), { times: 1 });

    await page.goto(`/rutas/${id}`);

    await expect(page.getByRole("alert")).toContainText("No se ha podido cargar el recorrido.");
    await expect(figures(page)).toBeVisible();
    await page.getByRole("button", { name: "Reintentar" }).click();
    await expect(lines(page)).toHaveCount(1);

    await page.route("**/estadisticas?*", (route) => route.abort(), { times: 1 });
    await page.reload();
    // Un solo aviso: los parciales no lo repiten.
    await expect(page.getByRole("alert")).toHaveCount(1);
    await expect(page.getByRole("alert")).toContainText("No se puede conectar");
    await expect(lines(page)).toHaveCount(1);
    await page.getByRole("button", { name: "Reintentar" }).click();
    await expect(figures(page)).toBeVisible();

    // Al cambiar de parciales: las cifras y las gráficas se quedan.
    await page.route("**/estadisticas?*", (route) => route.abort(), { times: 1 });
    await choose(page, "Por tiempo");
    await expect(splits(page).getByRole("alert")).toBeVisible();
    await expect(figures(page)).toBeVisible();
    await expect(chart(page)).toBeVisible();
    await splits(page).getByRole("button", { name: "Reintentar" }).click();
    await expect(rows(page)).toHaveCount(6);
  });
});

test.describe("Mapa de la ruta", () => {
  test("Recorrido en el mapa: inicio, fin y la pausa sin unir", async ({ page, baseURL }) => {
    await open(
      page,
      baseURL!,
      gpxFile([
        {
          type: "running",
          segments: [line(301), line(301, 2, 1, 900).map((p) => ({ ...p, north: p.north + 800 }))],
        },
      ]),
    );

    await expect(lines(page)).toHaveCount(2);
    await expect(map(page).getByText("Inicio")).toBeVisible();
    await expect(map(page).getByText("Fin")).toBeVisible();
    await expect(map(page).getByRole("button", { name: "Ampliar" })).toBeVisible();
    await expect(map(page).getByRole("link", { name: /OpenStreetMap contributors/ })).toBeVisible();
    // El recorrido entero cabe en el mapa.
    const box = (await map(page).boundingBox())!;
    for (const path of await lines(page).all()) {
      const drawn = (await path.boundingBox())!;
      expect(drawn.y).toBeGreaterThanOrEqual(box.y);
      expect(drawn.y + drawn.height).toBeLessThanOrEqual(box.y + box.height);
    }
  });

  test("Sin puntos que dibujar: se indica", async ({ page, baseURL }) => {
    await open(page, baseURL!, jsonFile(line().map((p) => ({ ...p, prec: 100 }))));

    await expect(page.getByRole("region", { name: "Mapa", exact: true })).toContainText(
      "Esta ruta no tiene ningún recorrido que mostrar.",
    );
    await expect(map(page)).toHaveCount(0);
  });

  test("Mapa no disponible: el recorrido sigue visible y se avisa", async ({
    page,
    baseURL,
    external,
  }) => {
    external.fail = true;
    await open(page, baseURL!);
    const warning = page.getByText("No se ha podido cargar el fondo del mapa.");

    await expect(warning).toBeVisible();
    await expectDrawn(page);

    external.fail = false;
    await map(page).getByRole("button", { name: "Alejar" }).click();
    await expect(warning).toHaveCount(0);
  });
});

test.describe("Elección del mapa", () => {
  test("Primer mapa: OpenStreetMap y aviso de lo que recibe", async ({
    page,
    baseURL,
    external,
  }) => {
    await open(page, baseURL!);

    await expect(background(page)).toHaveValue("osm");
    await expect(page.getByRole("region", { name: "Mapa", exact: true })).toContainText(
      `OpenStreetMap recibe tu dirección IP, la zona del mapa que ves y la dirección de esta web (${baseURL}).`,
    );
    await expect.poll(() => hosts(external)).toEqual(["tile.openstreetmap.org"]);
  });

  test("Cambiar de mapa: cambia sin recargar y se recuerda", async ({
    page,
    baseURL,
    external,
  }) => {
    await open(page, baseURL!);
    await page.evaluate(() => Object.assign(window, { sinRecargar: true }));
    const attribution = map(page).locator(".leaflet-control-attribution");

    await background(page).selectOption("cyclosm");

    await expect(attribution).toContainText("CyclOSM");
    await expect.poll(() => hosts(external).join()).toContain("tile-cyclosm.openstreetmap.fr");
    expect(await page.evaluate(() => "sinRecargar" in window)).toBe(true);
    await background(page).selectOption("topo");
    await expect(attribution).toContainText("OpenTopoMap");
    await expect(attribution).not.toContainText("CyclOSM");
    external.requests.length = 0;
    await page.reload();
    await expect(background(page)).toHaveValue("topo");
    await expect.poll(() => hosts(external).join()).toContain("opentopomap.org");
    expect(hosts(external).every((host) => host.endsWith("opentopomap.org"))).toBe(true);
  });

  test("Sin mapas: el recorrido sobre fondo liso y ninguna petición fuera", async ({
    page,
    baseURL,
    external,
  }) => {
    await open(page, baseURL!);
    await background(page).selectOption("ninguno");
    const [other] = await upload(page, gpxFile([track(7200)]));
    await page.waitForLoadState("networkidle");
    external.requests.length = 0;

    await page.goto(`/rutas/${other}`);

    await expectDrawn(page);
    await expect(map(page).locator("img.leaflet-tile")).toHaveCount(0);
    await map(page).getByRole("button", { name: "Alejar" }).click();
    await page.waitForLoadState("networkidle");
    expect(external.requests).toEqual([]);
    await expect(page.getByText("Sin mapas no se pide nada a otros servidores.")).toBeVisible();
  });
});

test.describe("Peticiones a terceros", () => {
  test("Solo el mapa elegido: nada fuera salvo sus imágenes, y solo en el detalle", async ({
    page,
    baseURL,
    external,
  }) => {
    await newPerson(page, baseURL!);
    const [id] = await upload(page, usual());
    for (const path of ["/rutas", "/rutas?vista=calendario"]) {
      await page.goto(path, { waitUntil: "networkidle" });
    }
    expect(external.requests).toEqual([]);

    await page.goto(`/rutas/${id}`, { waitUntil: "networkidle" });

    await expect.poll(() => external.requests.length).toBeGreaterThan(0);
    for (const request of external.requests) {
      expect(request.url()).toMatch(/^https:\/\/tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png$/);
      expect(request.resourceType()).toBe("image");
    }
  });

  test("Lo que recibe el proveedor: la instalación, pero no la ruta que se ve", async ({
    page,
    baseURL,
    external,
  }) => {
    await open(page, baseURL!);
    await expect.poll(() => external.requests.length).toBeGreaterThan(0);

    for (const request of external.requests) {
      expect((await request.allHeaders()).referer).toBe(`${baseURL}/`);
    }
  });
});

test.describe("Gráficas de la ruta", () => {
  test("Cambiar de gráfica: con sus unidades y el eje solo donde se puede", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!);
    const axis = charts(page).getByRole("group", { name: "Eje" });
    await expect(charts(page)).toContainText("Distancia acumulada (km) por tiempo (min)");
    await expect(axis).toHaveCount(0);

    await choose(page, "Velocidad");
    await expect(charts(page)).toContainText("Velocidad (km/h) por tiempo (min)");
    await axis.getByRole("radio", { name: "Distancia" }).check();
    await expect(charts(page)).toContainText("Velocidad (km/h) por distancia (km)");
    await choose(page, "Altitud");
    await expect(charts(page)).toContainText("Altitud (m) por distancia (km)");
    await expect(chart(page).locator("path.recharts-line-curve")).toBeVisible();
    await choose(page, "Por minuto");
    await expect(charts(page)).toContainText("Metros recorridos en cada minuto");
    await expect(axis).toHaveCount(0);
    await expect(chart(page).locator(".recharts-bar-rectangle")).toHaveCount(30);
  });

  test("Gráfica sin datos: se explica en su lugar", async ({ page, baseURL }) => {
    await open(page, baseURL!, jsonFile(line(101).map(({ at, north }) => ({ at, north }))));

    await choose(page, "Altitud");

    await expect(charts(page)).toContainText("Esta ruta no tiene datos de altitud.");
    await expect(chart(page)).toHaveCount(0);
  });
});

test.describe("Punto de la gráfica en el mapa", () => {
  test("Recorrer con el ratón: el valor y su lugar, que desaparece al salir", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!);
    await choose(page, "Altitud");
    await expect(marker(page)).toHaveCount(0);
    await chart(page).scrollIntoViewIfNeeded();
    const box = (await chart(page).boundingBox())!;

    await page.mouse.move(box.x + box.width * 0.4, box.y + box.height / 2);

    await expect(tooltip(page)).toContainText(/\d{3} m/);
    await expect(marker(page)).toHaveCount(1);
    const first = await marker(page).getAttribute("d");
    await page.mouse.move(box.x + box.width * 0.8, box.y + box.height / 2);
    await expect.poll(() => marker(page).getAttribute("d")).not.toBe(first);
    await page.mouse.move(1, 1);
    await expect(marker(page)).toHaveCount(0);
  });

  test.describe("en una pantalla táctil", () => {
    test.use({ hasTouch: true });

    test("Recorrer con el dedo: el valor y el marcador lo siguen", async ({ page, baseURL }) => {
      await open(page, baseURL!);
      await choose(page, "Altitud");
      await chart(page).scrollIntoViewIfNeeded();
      const box = (await chart(page).boundingBox())!;
      const client = await page.context().newCDPSession(page);
      const touch = (type: "touchStart" | "touchMove" | "touchEnd", part?: number) =>
        client.send("Input.dispatchTouchEvent", {
          type,
          touchPoints:
            part === undefined
              ? []
              : [{ x: box.x + box.width * part, y: box.y + box.height / 2 }],
        });
      await expect(marker(page)).toHaveCount(0);

      await touch("touchStart", 0.3);
      await touch("touchMove", 0.4);

      await expect(tooltip(page)).toContainText(/\d{3} m/);
      await expect(marker(page)).toHaveCount(1);
      const position = await marker(page).getAttribute("d");
      const value = await tooltip(page).innerText();
      await touch("touchMove", 0.8);
      await expect.poll(() => marker(page).getAttribute("d")).not.toBe(position);
      expect(await tooltip(page).innerText()).not.toBe(value);
      await touch("touchEnd");
    });
  });

  test("Recorrer con el teclado: las flechas avanzan muestra a muestra", async ({
    page,
    baseURL,
  }) => {
    // Pocas muestras y muy separadas: cada una es un punto distinto del mapa.
    await open(page, baseURL!, jsonFile(line(11, 5, 5)));
    await choose(page, "Altitud");
    await page.getByRole("radio", { name: "Tiempo", exact: true }).focus();
    await page.keyboard.press("Tab");

    const positions: string[] = [];
    const values: string[] = [];
    for (let i = 0; i < 4; i++) {
      await expect(marker(page)).toHaveCount(1);
      if (i > 0) await expect.poll(() => marker(page).getAttribute("d")).not.toBe(positions[i - 1]);
      positions.push((await marker(page).getAttribute("d"))!);
      values.push(await tooltip(page).innerText());
      await page.keyboard.press("ArrowRight");
    }

    expect(new Set(positions).size).toBe(4);
    // Los minutos 0, 5, 10 y 15 segundos de la ruta.
    expect(values.map((value) => value.split("\n")[0])).toEqual(["0,0′", "0,1′", "0,2′", "0,3′"]);
    await page.keyboard.press("ArrowLeft");
    await expect.poll(() => marker(page).getAttribute("d")).toBe(positions[3]);
  });

  test("Gráfica por minuto: se ve el valor y ningún marcador", async ({ page, baseURL }) => {
    await open(page, baseURL!);
    await choose(page, "Por minuto");
    await chart(page).scrollIntoViewIfNeeded();

    await chart(page).locator(".recharts-bar-rectangle").nth(5).hover();

    await expect(tooltip(page)).toContainText(/1[12]\d m/);
    await expect(marker(page)).toHaveCount(0);
  });
});

test.describe("Parciales en la página", () => {
  test("Cambiar los parciales: sin perder el mapa ni las gráficas, y se recuerda", async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL!);
    await expect(rows(page)).toHaveCount(4);
    await expect(splits(page)).toContainText("Cada 1 km · 4 tramos");
    await expect(rows(page).first()).toContainText("Km 1");
    await expect(rows(page).last()).toContainText("Final");
    for (const element of [map(page), chart(page)]) {
      await element.evaluate((node) => Object.assign(node, { original: true }));
    }

    await choose(page, "Por tiempo");

    await expect(splits(page)).toContainText("Cada 5 min · 6 tramos");
    await expect(rows(page).first()).toContainText("5 min");
    for (const element of [map(page), chart(page)]) {
      expect(await element.evaluate((node) => "original" in node)).toBe(true);
    }
    await splits(page).getByLabel("Cada").selectOption("600");
    await expect(rows(page)).toHaveCount(3);
    const [other] = await upload(page, gpxFile([track(7200, "running", undefined, 1801)]));
    await page.goto(`/rutas/${other}`);
    await expect(splits(page)).toContainText("Cada 10 min · 3 tramos");
  });

  test("Muchos parciales: se indica cuántos faltan y se ven todos", async ({ page, baseURL }) => {
    await open(page, baseURL!);
    await splits(page).getByLabel("Cada").selectOption("100");
    await expect(splits(page)).toContainText("36 tramos");
    await expect(rows(page)).toHaveCount(10);

    await splits(page).getByRole("button", { name: "Ver los 26 restantes" }).click();

    await expect(rows(page)).toHaveCount(36);
    await splits(page).getByRole("button", { name: "Ver menos" }).click();
    await expect(rows(page)).toHaveCount(10);
  });

  test("Demasiados parciales en la página: lo explica y ofrece el primero que cabe", async ({
    page,
    baseURL,
  }) => {
    await open(
      page,
      baseURL!,
      jsonFile(
        [
          { at: 0, north: 0 },
          { at: 89 * 86_400, north: 600_000 },
        ],
        { actividad: "otras", duracionSegundos: 89 * 86_400 },
      ),
    );

    await splits(page).getByLabel("Cada").selectOption("100");

    await expect(splits(page)).toContainText("más de 5.000 parciales");
    await expect(figures(page)).toBeVisible();
    await expect(lines(page)).toHaveCount(1);
    await choose(page, "Por minuto");
    await expect(charts(page)).toContainText("demasiado para dibujarla minuto a minuto");
    await splits(page).getByRole("button", { name: "Ver cada 200 m" }).click();
    await expect(splits(page).getByLabel("Cada")).toHaveValue("200");
    await expect(splits(page)).toContainText("3000 tramos");
  });

  test("Ruta demasiado corta: se indica el mínimo", async ({ page, baseURL }) => {
    await open(page, baseURL!, jsonFile(line(6)));

    await expect(splits(page)).toContainText("mínimo 20 m");
    await choose(page, "Por tiempo");
    await expect(splits(page)).toContainText("mínimo 10 s");
  });
});

test.describe("Descarga desde la web", () => {
  test("Descargar desde el detalle: el archivo con su nombre y la página igual", async ({
    page,
    baseURL,
  }) => {
    const id = await open(page, baseURL!);
    const base = "tolochatracks_20260501_1000_correr_ficticia-1";

    for (const [button, name] of [
      ["Descargar GPX", `${base}.gpx`],
      ["Descargar JSON", `${base}.json`],
      ["Descargar Original", `${base}_original.json`],
    ] as const) {
      const downloading = page.waitForEvent("download");
      await page.getByRole("button", { name: button }).click();
      const download = await downloading;

      expect(download.suggestedFilename()).toBe(name);
      const content = readFileSync(await download.path(), "utf8");
      expect(content.length).toBeGreaterThan(1000);
      if (button === "Descargar Original") expect(content).toBe(usual().toString());
    }
    await expect(page).toHaveURL(`${baseURL}/rutas/${id}`);
    await expect(figures(page)).toBeVisible();
  });

  test("Fallo de la descarga: se ve el motivo y se puede repetir", async ({ page, baseURL }) => {
    await open(page, baseURL!);
    await page.route("**/gpx", (route) => route.abort(), { times: 1 });

    await page.getByRole("button", { name: "Descargar GPX" }).click();

    await expect(downloads(page).getByRole("alert")).toContainText(
      "No se ha podido descargar: No se puede conectar con el servicio",
    );
    const downloading = page.waitForEvent("download");
    await downloads(page).getByRole("button", { name: "Reintentar" }).click();
    expect((await downloading).suggestedFilename()).toMatch(/\.gpx$/);
    await expect(downloads(page).getByRole("alert")).toHaveCount(0);
  });

  test("Original con varias rutas: se avisa junto a la descarga de un GPX", async ({
    page,
    baseURL,
  }) => {
    const notice = "incluye todas las rutas que tuviera ese archivo";
    await open(page, baseURL!);
    await expect(downloads(page)).not.toContainText(notice);

    const [id] = await upload(page, gpxFile([track(7200), track(14_400)]));
    await page.goto(`/rutas/${id}`);

    await expect(downloads(page)).toContainText(notice);
  });
});

test.describe("Detalle accesible", () => {
  test("Detalle con teclado: todo se alcanza y se puede salir", async ({ page, baseURL }) => {
    await open(page, baseURL!);
    await expectDrawn(page);
    await expect(chart(page)).toBeVisible();

    // En el orden de la página: llegar al siguiente demuestra que se sale del anterior.
    await tabTo(page, "section[aria-label=Descargas] button");
    await tabTo(page, "section[aria-label=Mapa] select");
    await tabTo(page, ".leaflet-container");
    await page.keyboard.press("+");
    await tabTo(page, ".leaflet-control-zoom-in");
    await tabTo(page, "input[name=grafica]");
    await tabTo(page, "section[aria-label='Gráficas'] [tabindex='0']");
    await page.keyboard.press("ArrowRight");
    await tabTo(page, "input[name=parciales]");
    await tabTo(page, "section[aria-label=Parciales] select");
  });

  test("Detalle en el móvil: sin desplazamiento horizontal", async ({
    page,
    baseURL,
  }, testInfo) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await open(
      page,
      baseURL!,
      gpxFile([
        { name: "Recorrido".repeat(20), type: "running", segments: [changingPace()] },
      ]),
    );

    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      for (const width of [360, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        await expectDrawn(page);
        await expect(chart(page)).toBeVisible();
        expect(await hasHorizontalScroll(page)).toBe(false);
        await page.screenshot({
          path: testInfo.outputPath(`detalle-${colorScheme}-${width}.png`),
          fullPage: true,
        });
      }
    }
  });

  test("Destacados sin color: con icono y texto", async ({ page, baseURL }) => {
    await open(page, baseURL!, jsonFile(changingPace()));

    const fastest = rows(page).filter({ hasText: "Más rápido" });
    const slowest = rows(page).filter({ hasText: "Más lento" });
    await expect(fastest).toContainText("Km 2");
    await expect(slowest).toContainText("Km 3");
    await expect(fastest.locator("svg.lucide-trophy")).toBeVisible();
    await expect(slowest.locator("svg.lucide-trending-down")).toBeVisible();
    for (const [name, label] of [
      ["start", "Inicio"],
      ["end", "Fin"],
    ]) {
      const endpoint = map(page).locator(`.route-marker-${name}`);
      await expect(endpoint).toHaveText(label!);
      await expect(endpoint.locator("svg")).toBeVisible();
    }
  });
});
