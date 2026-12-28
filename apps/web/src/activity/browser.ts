// Navegador declarado -> nombre corto para el listado. El completo queda en el detalle.
export function shortBrowser(userAgent: string | null | undefined): string {
  const ua = userAgent?.trim();
  if (!ua) return "Navegador desconocido";
  if (ua.startsWith("TolochaTracks")) return "TolochaTracks";

  let name: string | undefined;
  if (ua.includes("Firefox/") || ua.includes("FxiOS/")) name = "Firefox";
  else if (ua.includes("Edg/") || ua.includes("Edge/")) name = "Edge";
  else if (ua.includes("OPR/")) name = "Opera";
  else if (ua.includes("Chrome/") || ua.includes("CriOS/") || ua.includes("Chromium/")) {
    name = "Chrome";
  } else if (ua.includes("Safari/") && ua.includes("Version/")) name = "Safari";
  if (!name) return "Navegador desconocido";

  let system: string | undefined;
  if (/iPhone|iPad|iPod/.test(ua)) system = "iOS";
  else if (ua.includes("Android")) system = "Android";
  else if (ua.includes("Windows")) system = "Windows";
  else if (ua.includes("Mac OS X") || ua.includes("Macintosh")) system = "macOS";
  else if (ua.includes("CrOS")) system = "ChromeOS";
  else if (ua.includes("Linux")) system = "Linux";

  return system ? `${name} en ${system}` : name;
}
