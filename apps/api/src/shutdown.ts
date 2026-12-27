import type { Server } from "node:http";
import type { Logger } from "./logger.ts";

/** Docker mata el proceso a los 10 segundos: se deja margen para cerrar. */
export const DRAIN_TIMEOUT_MS = 7000;
const CLOSE_TIMEOUT_MS = 1000;

/** Deja de aceptar conexiones, termina las peticiones en curso y cierra recursos. */
export async function shutdown(
  server: Server,
  close: () => Promise<void>,
  logger: Logger,
): Promise<void> {
  const force = setTimeout(() => server.closeAllConnections(), DRAIN_TIMEOUT_MS);
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
    server.closeIdleConnections();
  });
  clearTimeout(force);

  let timer: NodeJS.Timeout | undefined;
  await Promise.race([
    close().catch((error: unknown) => logger.error("Error al cerrar las conexiones", error)),
    new Promise<void>((resolve) => {
      timer = setTimeout(resolve, CLOSE_TIMEOUT_MS);
    }),
  ]);
  clearTimeout(timer);
}

export function handleSignals(stop: () => Promise<void>, logger: Logger): void {
  let stopping = false;
  const onSignal = (signal: NodeJS.Signals) => {
    if (stopping) return;
    stopping = true;
    logger.info(`Recibida ${signal}: parando`);
    stop().then(
      // Conserva el código de error si el arranque falló mientras se paraba.
      () => process.exit(),
      (error: unknown) => {
        logger.error("La parada ha fallado", error);
        process.exit(1);
      },
    );
  };
  process.on("SIGTERM", onSignal);
  process.on("SIGINT", onSignal);
}
