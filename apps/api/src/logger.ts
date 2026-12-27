import { inspect } from "node:util";

export interface Logger {
  info(message: string): void;
  error(message: string, error?: unknown): void;
}

export interface LoggerOptions {
  /** Valores que nunca deben aparecer en los registros. */
  secrets?: string[];
  write?: (line: string) => void;
  writeError?: (line: string) => void;
}

export function redact(text: string, secrets: string[]): string {
  return secrets.filter(Boolean).reduce((out, secret) => out.replaceAll(secret, "***"), text);
}

function describeError(error: unknown): string {
  // Solo la traza: los errores de base de datos pueden llevar la consulta y sus datos.
  if (error instanceof Error) return error.stack ?? error.message;
  return typeof error === "string" ? error : inspect(error, { depth: 1 });
}

export function createLogger(options: LoggerOptions = {}): Logger {
  const secrets = options.secrets ?? [];
  const write = options.write ?? ((line: string) => process.stdout.write(`${line}\n`));
  const writeError = options.writeError ?? ((line: string) => process.stderr.write(`${line}\n`));

  return {
    info: (message) => write(redact(message, secrets)),
    error: (message, error) => {
      const detail = error === undefined ? "" : `: ${describeError(error)}`;
      writeError(redact(`${message}${detail}`, secrets));
    },
  };
}
