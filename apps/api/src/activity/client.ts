// De la petición al origen, la IP y el navegador que se anotan. Funciones puras.
import type { ActivityOrigin } from "../db/schema.ts";

export interface ClientRequest {
  ip?: string | undefined;
  headers: {
    "user-agent"?: string | string[] | undefined;
  };
}

export interface Client {
  origen: "web" | "app" | "otro";
  ip?: string | undefined;
  navegador?: string | undefined;
}

export interface Actor {
  origen: ActivityOrigin;
  ip?: string | undefined;
  navegador?: string | undefined;
}

export const SYSTEM_ACTOR: Actor = { origen: "sistema" };
export const ADMIN_ACTOR: Actor = { origen: "administracion" };

const MAX_BROWSER = 300;

const withoutControls = (text: string) =>
  Array.from(text)
    .filter((char) => {
      const code = char.codePointAt(0)!;
      return !(code <= 0x1f || (code >= 0x7f && code <= 0x9f));
    })
    .join("");

/** El origen se deduce de lo que declara la petición; es orientativo. */
export function clientOf(req: ClientRequest): Client {
  const header = req.headers["user-agent"];
  const userAgent = Array.isArray(header) ? header.join(" ") : header;
  const origen = userAgent?.startsWith("TolochaTracks")
    ? "app"
    : userAgent?.includes("Mozilla/")
      ? "web"
      : "otro";
  const ip = req.ip?.replace(/^::ffff:/i, "") || undefined;
  const clean = userAgent
    ? [...withoutControls(userAgent).trim()].slice(0, MAX_BROWSER).join("")
    : "";
  return {
    origen,
    ...(ip ? { ip } : {}),
    ...(clean ? { navegador: clean } : {}),
  };
}

export function actorOf(req: ClientRequest): Actor {
  const { origen, ip, navegador } = clientOf(req);
  return {
    origen,
    ...(ip ? { ip } : {}),
    ...(navegador ? { navegador } : {}),
  };
}
