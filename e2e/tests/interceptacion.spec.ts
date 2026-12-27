import { expect, test } from "./fixtures.ts";

const TILE = "https://tile.openstreetmap.org/0/0/0.png";

/** Carga una imagen de otro dominio, como haría un mapa. */
const load = (url: string) =>
  new Promise<boolean>((resolve) => {
    const image = new Image();
    image.onload = () => resolve(true);
    image.onerror = () => resolve(false);
    image.src = url;
  });

test.describe("Peticiones interceptadas en los tests", () => {
  test("una petición a otro dominio se responde con una imagen propia", async ({
    page,
    external,
  }) => {
    await page.goto("/");

    expect(await page.evaluate(load, TILE)).toBe(true);
    expect(external.requests.map((request) => request.url())).toEqual([TILE]);
  });

  test("una petición a otro dominio sin interceptar hace fallar el test", async ({ page }) => {
    test.fail(true, "La comprobación final debe detectar la petición que escapa");
    // La ruta de la página tiene prioridad sobre la que intercepta: la deja salir.
    await page.route(TILE, (route) => route.continue());
    await page.goto("/");

    await page.evaluate(load, TILE);
  });
});
