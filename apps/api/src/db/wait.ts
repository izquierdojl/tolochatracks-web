import type { Logger } from "../logger.ts";

export const DATABASE_WAIT_MS = 60_000;
const RETRY_MS = 1000;

export class DatabaseUnavailableError extends Error {
  constructor(host: string, port: number, seconds: number) {
    super(`No se pudo conectar con MariaDB en ${host}:${port} tras ${seconds} segundos`);
    this.name = "DatabaseUnavailableError";
  }
}

export interface WaitOptions {
  host: string;
  port: number;
  ping: () => Promise<void>;
  logger: Logger;
  timeoutMs?: number;
}

export async function waitForDatabase(options: WaitOptions): Promise<void> {
  const { host, port, ping, logger, timeoutMs = DATABASE_WAIT_MS } = options;
  let expired = false;
  let deadline: NodeJS.Timeout | undefined;
  const failure = new Promise<never>((_resolve, reject) => {
    deadline = setTimeout(() => {
      expired = true;
      reject(new DatabaseUnavailableError(host, port, timeoutMs / 1000));
    }, timeoutMs);
  });

  const attempts = async () => {
    let announced = false;
    while (!expired) {
      try {
        await ping();
        return;
      } catch {
        // El error del controlador no se registra: basta con saber qué se espera.
        if (!announced) logger.info(`Esperando a MariaDB en ${host}:${port}`);
        announced = true;
        await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
      }
    }
  };

  try {
    await Promise.race([attempts(), failure]);
  } finally {
    clearTimeout(deadline);
  }
}
