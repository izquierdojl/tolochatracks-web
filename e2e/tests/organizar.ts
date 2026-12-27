// Lo que comparten los tests de edición, etiquetas, selección y papelera.
import type { TestInfo } from "@playwright/test";
import { expect, type Locator, type Page } from "@playwright/test";
import { hasHorizontalScroll, newPerson, uploadTracks, track, at } from "./rutas.ts";
import type { FakeTrack } from "../../apps/api/test/fixtures/tracks.ts";

export const main = (page: Page) => page.getByRole("main");
export const cards = (page: Page) => main(page).locator("a[href^='/rutas/']");
export const card = (page: Page, text: string) => cards(page).filter({ hasText: text });

/** «Senda» el 2 de mayo, «Pinar» el 1 y «Umbría» el 30 de abril. */
export const three = (): FakeTrack[] => [
  track(at("2026-05-02T08:00:00Z"), "hiking", "Senda"),
  track(at("2026-05-01T08:00:00Z"), "hiking", "Pinar"),
  track(at("2026-04-30T08:00:00Z"), "hiking", "Umbría"),
];

export async function edit(page: Page, id: number, data: object) {
  const response = await page.request.patch(`/api/v1/rutas/${id}`, { data });
  expect(response.status()).toBe(200);
}

export async function sendToTrash(page: Page, rutas: number[]) {
  const response = await page.request.post("/api/v1/rutas/papelera", { data: { rutas } });
  expect(response.status()).toBe(204);
}

export async function open(page: Page, baseURL: string, tracks = three()) {
  await newPerson(page, baseURL);
  return tracks.length ? uploadTracks(page, tracks) : [];
}

/** Capturas en ambos temas y anchuras, sin desplazamiento horizontal. */
export async function review(page: Page, testInfo: TestInfo, name: string) {
  const previous = page.viewportSize()!;
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const width of [360, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      // Las gráficas tardan un instante en ajustarse a la anchura nueva.
      await expect.poll(() => hasHorizontalScroll(page)).toBe(false);
      await page.screenshot({
        path: testInfo.outputPath(`${name}-${colorScheme}-${width}.png`),
        fullPage: true,
      });
    }
  }
  await page.setViewportSize(previous);
}

/** Avanza con el tabulador hasta ese control y comprueba que el foco se ve. */
export async function tabOnto(page: Page, target: Locator, limit = 60) {
  for (let i = 0; i < limit; i++) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((element) => element === document.activeElement)) {
      await expect(target).not.toHaveCSS("outline-style", "none");
      return;
    }
  }
  throw new Error("No se llega al control con el tabulador");
}
