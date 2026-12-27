import { isIP } from "node:net";
import { z } from "zod";

const port = z.coerce.number().int().min(1).max(65535);
const required = z.string().trim().min(1);

const PROXY_NAMES = new Set(["loopback", "linklocal", "uniquelocal"]);

// Los rangos más amplios admitidos son los privados mayores: 10.0.0.0/8 y fc00::/7.
const MIN_PREFIX = { 4: 8, 6: 7 } as const;
const MAPPED_PREFIX = 96;
/** `::ffff:0:0/96`: donde Express sitúa las IPv4 al compararlas con rangos IPv6. */
const MAPPED = 0xffffn << 32n;

function ipv6Value(address: string): bigint | undefined {
  // `URL` valida y deja la forma canónica; no admite zonas como `%eth0`.
  const url = URL.parse(`http://[${address}]/`);
  if (!url) return undefined;
  const [head = "", tail] = url.hostname.slice(1, -1).split("::");
  const groups = (part = "") => part.split(":").filter(Boolean);
  const left = groups(head);
  const right = groups(tail);
  const zeros = Array<string>(8 - left.length - right.length).fill("0");
  return [...left, ...zeros, ...right].reduce((all, g) => (all << 16n) | BigInt(`0x${g}`), 0n);
}

/** Si el rango incluye IPv4 mapeadas, se le exige lo mismo que a uno IPv4. */
function isIpv6Range(address: string, bits: number): boolean {
  const value = ipv6Value(address);
  if (value === undefined) return false;
  const shift = BigInt(128 - Math.min(bits, MAPPED_PREFIX));
  const coversMapped = value >> shift === MAPPED >> shift;
  return bits >= (coversMapped ? MAPPED_PREFIX + MIN_PREFIX[4] : MIN_PREFIX[6]);
}

/** Una IP, un rango CIDR o un nombre de Express. Nunca «cualquier dirección». */
function isProxy(value: string): boolean {
  if (PROXY_NAMES.has(value)) return true;
  const [address = "", prefix, ...rest] = value.split("/");
  const family = isIP(address);
  if (!family || rest.length) return false;
  const max = family === 4 ? 32 : 128;
  if (prefix !== undefined && !/^\d{1,3}$/.test(prefix)) return false;
  const bits = prefix === undefined ? max : Number(prefix);
  if (bits > max) return false;
  return family === 4 ? bits >= MIN_PREFIX[4] : isIpv6Range(address, bits);
}

const trustedProxies = z
  .string()
  .default("")
  .transform((value) => value.split(",").map((item) => item.trim()).filter(Boolean))
  .refine((items) => items.every(isProxy));

const schema = z.object({
  HOST: z.string().trim().min(1).default("0.0.0.0"),
  PORT: port.default(3000),
  DB_HOST: required,
  DB_PORT: port.default(3306),
  DB_NAME: required,
  DB_USER: required,
  DB_PASSWORD: z.string().min(1),
  STATIC_DIR: z.string().optional(),
  // Sin validar aquí: con cuentas ya creadas se ignoran aunque sean incorrectos.
  ADMIN_EMAIL: z.string().optional(),
  ADMIN_PASSWORD: z.string().optional(),
  TRUSTED_PROXIES: trustedProxies,
  // Compose pasa vacías las variables opcionales que no se definen.
  ALLOW_INSECURE_HTTP: z.enum(["", "true", "false"]).default("false"),
});

export interface Config {
  host: string;
  port: number;
  db: { host: string; port: number; name: string; user: string; password: string };
  staticDir: string | undefined;
  admin: { email: string | undefined; password: string | undefined };
  trustedProxies: string[];
  allowInsecureHttp: boolean;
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
    admin: { email: v.ADMIN_EMAIL, password: v.ADMIN_PASSWORD },
    trustedProxies: v.TRUSTED_PROXIES,
    allowInsecureHttp: v.ALLOW_INSECURE_HTTP === "true",
  };
}
