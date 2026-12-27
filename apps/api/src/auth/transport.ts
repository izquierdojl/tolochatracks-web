import type { Request } from "express";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Cifrada, dirigida al propio equipo o permitida por la configuración. Se mira
 * `Host` y no la IP porque en Docker la IP puede ser la de la pasarela. Protege
 * a la persona de enviar su contraseña en claro; no autoriza a nadie.
 */
export function isProtectedConnection(req: Request, allowInsecureHttp: boolean): boolean {
  if (req.secure || allowInsecureHttp) return true;
  const host = req.headers.host?.toLowerCase().replace(/:\d*$/, "") ?? "";
  return LOCAL_HOSTS.has(host);
}

const origin = (value: string) => {
  try {
    return new URL(value).origin;
  } catch {
    return undefined;
  }
};

/** Sin `Origin` no es un navegador, y la cookie `SameSite=Strict` cubre el resto. */
export function isOwnOrigin(req: Request): boolean {
  const declared = req.headers.origin;
  if (declared === undefined) return true;
  const own = origin(`${req.protocol}://${req.host}`);
  return own !== undefined && origin(declared) === own;
}
