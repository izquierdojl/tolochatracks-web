// Rutas ficticias en cuentas nuevas, subidas por la API pública.
import { expect, type Page } from "@playwright/test";
import { type FakePoint, type FakeTrack, gpxFile, line } from "../../apps/api/test/fixtures/tracks.ts";
import { createPerson, signIn } from "./accounts.ts";

/** Segundos desde el 1 de mayo de 2026 a las 10:00 en Madrid. */
export const at = (instant: string) =>
  (Date.parse(instant) - Date.parse("2026-05-01T08:00:00.000Z")) / 1000;

export const track = (from: number, type = "running", name?: string, count = 61): FakeTrack => ({
  type,
  ...(name === undefined ? {} : { name }),
  segments: [line(count, 2, 1, from)],
});

/** Sube un archivo con la sesión de la página y devuelve los identificadores. */
export async function upload(page: Page, file: Buffer): Promise<number[]> {
  const response = await page.request.post("/api/v1/importaciones", {
    data: file,
    headers: { "Content-Type": "application/octet-stream" },
  });
  expect(response.status()).toBe(200);
  const { resultados } = (await response.json()) as { resultados: { ruta: { id: number } }[] };
  return resultados.map((result) => result.ruta.id);
}

export const uploadTracks = (page: Page, tracks: FakeTrack[]) => upload(page, gpxFile(tracks));

/** Entra con una cuenta nueva. */
export async function newPerson(page: Page, baseURL: string) {
  const person = await createPerson(baseURL);
  await signIn(page, person);
  return person;
}

/** Un kilómetro a cada velocidad, para que haya parciales más rápidos y lentos. */
export function changingPace(speeds = [2, 3, 1.5, 2.5]): FakePoint[] {
  const points: FakePoint[] = [{ at: 0, north: 0, alt: 500 }];
  for (const speed of speeds) {
    const seconds = Math.round(1000 / speed);
    for (let i = 0; i < seconds; i++) {
      const last = points[points.length - 1]!;
      points.push({ at: last.at + 1, north: last.north + speed, alt: 500 + last.north / 100 });
    }
  }
  return points;
}

export const hasHorizontalScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);

/** Tabula hasta el elemento pedido y comprueba que se ve su contorno. */
export async function tabTo(page: Page, selector: string, limit = 60) {
  // Sin el destino en la página, las pulsaciones se gastarían antes de que se pinte.
  await expect(page.locator(selector).first()).toBeAttached();
  for (let i = 0; i < limit; i++) {
    await page.keyboard.press("Tab");
    const state = await page.evaluate((wanted) => {
      const active = document.activeElement as HTMLElement;
      // En los botones de radio, el foco lo dibuja su etiqueta.
      const drawn = active.matches("input[type=radio]") ? active.parentElement! : active;
      return { found: active.matches(wanted), outline: getComputedStyle(drawn).outlineStyle };
    }, selector);
    if (state.found) {
      expect(state.outline, `Foco visible en ${selector}`).not.toBe("none");
      return;
    }
  }
  throw new Error(`No se llega con el tabulador a ${selector}`);
}
