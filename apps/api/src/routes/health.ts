import { z } from "zod";
import type { RouteDefinition } from "./define.ts";

export const healthSchema = z.object({
  status: z.enum(["ok", "degraded"]),
  version: z.string(),
  database: z.enum(["up", "down"]),
});

export type Health = z.infer<typeof healthSchema>;

/** Por debajo de los 5 segundos que admite la spec para responder. */
export const DATABASE_CHECK_TIMEOUT_MS = 3000;

async function isUp(check: () => Promise<void>, timeoutMs: number): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      check(),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error("Tiempo de espera agotado")), timeoutMs);
      }),
    ]);
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export function healthRoute(options: {
  version: string;
  checkDatabase: () => Promise<void>;
  timeoutMs?: number;
}): RouteDefinition {
  const { version, checkDatabase, timeoutMs = DATABASE_CHECK_TIMEOUT_MS } = options;
  return {
    method: "get",
    path: "/health",
    summary: "Estado del servicio",
    access: "public",
    responses: {
      200: { description: "Servicio disponible", schema: healthSchema },
      503: { description: "Base de datos no disponible", schema: healthSchema },
    },
    handler: async (_input, _req, res) => {
      const up = await isUp(checkDatabase, timeoutMs);
      const body: Health = {
        status: up ? "ok" : "degraded",
        version,
        database: up ? "up" : "down",
      };
      res
        .status(up ? 200 : 503)
        .set("Cache-Control", "no-store")
        .json(body);
    },
  };
}
