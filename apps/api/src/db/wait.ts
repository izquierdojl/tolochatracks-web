import type { Logger } from "../logger.ts";

export const DATABASE_WAIT_MS = 60_000;
const RETRY_MS = 1000;

export class DatabaseUnavailableError extends Error {
  constructor(host: string, port: number, seconds: number, reason?: string) {
    super(
      `No se pudo conectar con MariaDB en ${host}:${port} tras ${seconds} segundos` +
        (reason ? `: ${reason}` : ""),
    );
    this.name = "DatabaseUnavailableError";
  }
}

const REASONS: Record<string, string> = {
  ER_ACCESS_DENIED_ERROR: "MariaDB rechaza el usuario o la contraseña",
  ER_DBACCESS_DENIED_ERROR: "el usuario no tiene permiso sobre la base de datos",
  ER_BAD_DB_ERROR: "la base de datos no existe",
  ECONNREFUSED: "nada atiende en ese servidor y puerto",
  ENOTFOUND: "no se encuentra el servidor",
};

/** Solo se usa el código: el mensaje del controlador puede llevar datos de la conexión. */
function rejectionReason(error: unknown): string | undefined {
  const { code } = (error ?? {}) as { code?: unknown };
  if (typeof code !== "string") return undefined;
  return REASONS[code] ?? `código ${code}`;
}

export interface WaitOptions {
  host: string;
  port: number;
  ping: () => Promise<void>;
  logger: Logger;
  timeoutMs?: number;
  /** Cancela la espera; se rechaza con el motivo de la señal. */
  signal?: AbortSignal;
}

export async function waitForDatabase(options: WaitOptions): Promise<void> {
  const { host, port, ping, logger, timeoutMs = DATABASE_WAIT_MS, signal } = options;
  signal?.throwIfAborted();
  let expired = false;
  let deadline: NodeJS.Timeout | undefined;
  let retry: NodeJS.Timeout | undefined;
  let cancel = () => {};
  let reason: string | undefined;
  const failure = new Promise<never>((_resolve, reject) => {
    deadline = setTimeout(() => {
      expired = true;
      reject(new DatabaseUnavailableError(host, port, timeoutMs / 1000, reason));
    }, timeoutMs);
    cancel = () => {
      expired = true;
      reject(signal?.reason);
    };
    signal?.addEventListener("abort", cancel, { once: true });
  });

  const attempts = async () => {
    let announced = false;
    while (!expired) {
      try {
        await ping();
        return;
      } catch (error) {
        if (expired) return;
        const current = rejectionReason(error);
        if (!announced || current !== reason) {
          logger.info(`Esperando a MariaDB en ${host}:${port}${current ? `: ${current}` : ""}`);
        }
        announced = true;
        reason = current;
        await new Promise((resolve) => {
          retry = setTimeout(resolve, RETRY_MS);
        });
      }
    }
  };

  try {
    await Promise.race([attempts(), failure]);
  } finally {
    clearTimeout(deadline);
    clearTimeout(retry);
    signal?.removeEventListener("abort", cancel);
  }
}
