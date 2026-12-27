import { z } from "zod";

const port = z.coerce.number().int().min(1).max(65535);
const required = z.string().trim().min(1);

const schema = z.object({
  HOST: z.string().trim().min(1).default("0.0.0.0"),
  PORT: port.default(3000),
  DB_HOST: required,
  DB_PORT: port.default(3306),
  DB_NAME: required,
  DB_USER: required,
  DB_PASSWORD: z.string().min(1),
  STATIC_DIR: z.string().optional(),
});

export interface Config {
  host: string;
  port: number;
  db: { host: string; port: number; name: string; user: string; password: string };
  staticDir: string | undefined;
}

/** El mensaje nombra las variables afectadas y nunca incluye sus valores. */
export class ConfigError extends Error {
  readonly variables: string[];

  constructor(variables: string[]) {
    super(`Configuración no válida. Revisa estas variables: ${variables.join(", ")}`);
    this.name = "ConfigError";
    this.variables = variables;
  }
}

export function loadConfig(env: Record<string, string | undefined>): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    throw new ConfigError([...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))]);
  }
  const v = parsed.data;
  return {
    host: v.HOST,
    port: v.PORT,
    db: {
      host: v.DB_HOST,
      port: v.DB_PORT,
      name: v.DB_NAME,
      user: v.DB_USER,
      password: v.DB_PASSWORD,
    },
    staticDir: v.STATIC_DIR || undefined,
  };
}
