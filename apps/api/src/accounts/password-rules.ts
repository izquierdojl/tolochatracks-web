import { COMMON_PASSWORDS } from "./common-passwords.ts";
import { normalizePassword } from "./password.ts";

export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;

const comparable = (value: string) => normalizePassword(value).toLowerCase();

/** Motivo por el que no se admite una contraseña elegida, o `undefined` si sirve. */
export function passwordProblem(
  password: string,
  account: { email: string; name: string },
): string | undefined {
  // Caracteres Unicode, no bytes ni unidades UTF-16.
  const length = [...normalizePassword(password)].length;
  if (length < PASSWORD_MIN) return `Debe tener al menos ${PASSWORD_MIN} caracteres`;
  if (length > PASSWORD_MAX) return `Debe tener como máximo ${PASSWORD_MAX} caracteres`;
  const value = comparable(password);
  if (COMMON_PASSWORDS.has(value)) return "Es una contraseña demasiado común";
  if (value === comparable(account.email)) return "No puede ser el correo de la cuenta";
  if (value === comparable(account.name)) return "No puede ser el nombre de la cuenta";
  return undefined;
}
