// Cuentas ficticias creadas por la API pública, con el administrador de prueba.
import { randomUUID } from "node:crypto";
import { type APIRequestContext, expect, type Page, request } from "@playwright/test";
import { testAdmin } from "../../apps/api/test/integration/helpers.ts";

export { testAdmin };
export const PASSWORD = "senderos-de-la-umbria";

export interface Person {
  email: string;
  name: string;
  password: string;
}

export const uniqueEmail = () => `persona-${randomUUID().slice(0, 8)}@example.org`;

async function apiAs(baseURL: string, email: string, password: string) {
  const context: APIRequestContext = await request.newContext({ baseURL });
  // Los accesos en curso cuentan para el límite: si varios tests entran a la vez
  // como administrador, alguno recibe 429 durante un instante.
  await expect
    .poll(async () => {
      const login = await context.post("/api/v1/sesion", {
        data: { correo: email, clave: password },
      });
      return login.status();
    })
    .toBe(200);
  return context;
}

export async function createPerson(
  baseURL: string,
  options: {
    name?: string;
    email?: string;
    role?: "persona" | "administrador";
    temporary?: boolean;
  } = {},
): Promise<Person> {
  const email = options.email ?? uniqueEmail();
  const name = options.name ?? `Persona ${email.slice(8, 16)}`;
  const admin = await apiAs(baseURL, testAdmin.email, testAdmin.password);
  const created = await admin.post("/api/v1/cuentas", {
    data: { correo: email, nombre: name, rol: options.role ?? "persona" },
  });
  expect(created.status()).toBe(201);
  const { claveTemporal } = (await created.json()) as { claveTemporal: string };
  await admin.dispose();
  if (options.temporary) return { email, name, password: claveTemporal };

  const own = await apiAs(baseURL, email, claveTemporal);
  const changed = await own.put("/api/v1/cuenta/clave", {
    data: { actual: claveTemporal, nueva: PASSWORD },
  });
  expect(changed.status()).toBe(204);
  await own.dispose();
  return { email, name, password: PASSWORD };
}

/** El control de la cabecera que abre lo personal. */
export const userMenu = (page: Page) =>
  page.getByRole("banner").getByRole("button", { name: /^Menú de usuario/ });

export async function signOut(page: Page) {
  await userMenu(page).click();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
}

/** Rellena y envía el formulario de la pantalla de acceso, ya abierta. */
export async function fillLogin(page: Page, email: string, password: string) {
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("main").getByRole("button", { name: "Entrar" }).click();
}

export async function signIn(page: Page, person: { email: string; password: string }) {
  await page.goto("/acceso");
  await fillLogin(page, person.email, person.password);
  await expect(userMenu(page)).toBeVisible();
}
