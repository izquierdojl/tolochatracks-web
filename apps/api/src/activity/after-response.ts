import type { Response } from "express";

/**
 * Cuando la respuesta ha terminado o el cliente ha cortado, aunque ya lo hubiera
 * hecho: así no se evita dejar rastro cerrando la conexión antes de tiempo.
 */
export function afterResponse(res: Response, action: () => void): void {
  if (res.closed) action();
  else res.once("close", action);
}
