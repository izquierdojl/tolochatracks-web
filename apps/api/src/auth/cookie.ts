import type { CookieOptions, Request, Response } from "express";

export const COOKIE_NAME = "tolochatracks_sesion";
export const SESSION_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;

/** 32 bytes en base64url. */
const SESSION_ID = /^[A-Za-z0-9_-]{43}$/;

export function readSessionId(req: Request): string | undefined {
  for (const pair of req.headers.cookie?.split(";") ?? []) {
    const separator = pair.indexOf("=");
    if (pair.slice(0, separator).trim() !== COOKIE_NAME) continue;
    const value = pair.slice(separator + 1).trim();
    if (SESSION_ID.test(value)) return value;
  }
  return undefined;
}

const attributes = (req: Request): CookieOptions => ({
  httpOnly: true,
  sameSite: "strict",
  path: "/",
  secure: req.secure,
});

/** Sin «mantener», la cookie se olvida al cerrar el navegador. */
export function setSessionCookie(req: Request, res: Response, id: string, keep: boolean): void {
  res.cookie(COOKIE_NAME, id, {
    ...attributes(req),
    ...(keep ? { maxAge: SESSION_MAX_AGE_MS } : {}),
  });
}

export function clearSessionCookie(req: Request, res: Response): void {
  res.clearCookie(COOKIE_NAME, attributes(req));
}
