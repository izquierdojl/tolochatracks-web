import { argon2, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(argon2);

/** Se guardan con cada valor, para poder subirlos sin invalidar los anteriores. */
const PARAMETERS = { memory: 19_456, passes: 2, parallelism: 1 };
const SALT_BYTES = 16;
const TAG_BYTES = 32;

const PHC = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/;

/** Para que un acento escrito con otro teclado sea el mismo. */
export const normalizePassword = (password: string) => password.normalize("NFC");

const base64 = (value: Buffer) => value.toString("base64").replace(/=+$/, "");

export async function hashPassword(password: string): Promise<string> {
  const nonce = randomBytes(SALT_BYTES);
  const tag = await derive("argon2id", {
    ...PARAMETERS,
    message: normalizePassword(password),
    nonce,
    tagLength: TAG_BYTES,
  });
  const { memory, passes, parallelism } = PARAMETERS;
  return `$argon2id$v=19$m=${memory},t=${passes},p=${parallelism}$${base64(nonce)}$${base64(tag)}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const match = PHC.exec(stored);
  if (!match) return false;
  const [, memory, passes, parallelism, nonce = "", tag = ""] = match;
  const expected = Buffer.from(tag, "base64");
  const actual = await derive("argon2id", {
    memory: Number(memory),
    passes: Number(passes),
    parallelism: Number(parallelism),
    message: normalizePassword(password),
    nonce: Buffer.from(nonce, "base64"),
    tagLength: expected.length,
  });
  return timingSafeEqual(actual, expected);
}

let fictitious: Promise<string> | undefined;

/** Con una cuenta inexistente se calcula igual, para que el tiempo no la delate. */
export async function verifyAbsentPassword(password: string): Promise<false> {
  fictitious ??= hashPassword(randomBytes(32).toString("hex"));
  await verifyPassword(password, await fictitious);
  return false;
}

/** 32 símbolos, sin los que se confunden al copiarlos: l, o, 0 y 1. */
const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";

export const TEMPORARY_PASSWORD_DAYS = 7;

export const temporaryExpiry = (now: Date) =>
  new Date(now.getTime() + TEMPORARY_PASSWORD_DAYS * 24 * 60 * 60 * 1000);

export function temporaryPassword(): string {
  const group = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  return [group(), group(), group(), group()].join("-");
}
