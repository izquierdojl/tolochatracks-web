/** Dirección a la que volver tras entrar: nunca fuera de la propia web. */
export function safeReturn(value: string | null, origin: string): string {
  if (!value) return "/";
  try {
    const url = new URL(value, origin);
    // `//otro.sitio` como ruta se interpretaría como una dirección externa.
    if (url.origin !== origin || url.pathname.startsWith("//") || url.pathname === "/acceso") {
      return "/";
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "/";
  }
}

export const withReturn = (path: string, from: string) =>
  from === "/" ? path : `${path}?volver=${encodeURIComponent(from)}`;
