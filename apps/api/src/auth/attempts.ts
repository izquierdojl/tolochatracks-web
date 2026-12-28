import { isIPv6 } from "node:net";

export const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const MAX_KEYS = 10_000;

export const LIMIT_PER_ACCOUNT = 5;
export const LIMIT_PER_ADDRESS = 30;

export interface Limit {
  key: string;
  limit: number;
}

export type Reservation =
  | {
      allowed: true;
      /** El intento no cuenta como fallo. */
      release: () => void;
      /** Borra todos los fallos de una clave. */
      clear: (key: string) => void;
      /** Este intento ha completado el límite de esa clave. */
      reached: (key: string) => boolean;
    }
  | { allowed: false; retryAfterSeconds: number };

interface Entry {
  attempts: number[];
  blockedUntil: number | undefined;
}

/** Las IPv6 se agrupan por `/64`, que suele corresponder a un solo cliente. */
export function addressKey(address: string): string {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address)?.[1];
  if (mapped) return mapped;
  const plain = address.split("%")[0]!;
  if (!isIPv6(plain)) return address;

  const [head = "", tail] = plain.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const zeros = tail === undefined ? 0 : 8 - left.length - right.length;
  const groups = [...left, ...Array<string>(Math.max(0, zeros)).fill("0"), ...right];
  return `${groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(":")}::/64`;
}

/**
 * Cuenta fallos en memoria. Cada intento se reserva **antes** de comprobar la
 * contraseña: contar al terminar dejaría pasar muchos a la vez.
 */
export class AttemptLimiter {
  private readonly entries = new Map<string, Entry>();
  private readonly now: () => Date;
  private readonly maxKeys: number;

  constructor(options: { now?: () => Date; maxKeys?: number } = {}) {
    this.now = options.now ?? (() => new Date());
    this.maxKeys = options.maxKeys ?? MAX_KEYS;
  }

  get size(): number {
    return this.entries.size;
  }

  reserve(limits: Limit[]): Reservation {
    const now = this.now().getTime();
    // Primero se comprueban todas: un intento rechazado no cuenta ni prolonga.
    const waits = limits.map(({ key, limit }) => this.waitMs(key, limit, now));
    const wait = Math.max(0, ...waits);
    if (wait > 0) return { allowed: false, retryAfterSeconds: Math.ceil(wait / 1000) };

    const reachedKeys = new Set<string>();
    for (const { key, limit } of limits) {
      const entry = this.entry(key, now);
      entry.attempts.push(now);
      if (entry.attempts.length >= limit) {
        entry.blockedUntil = now + ATTEMPT_WINDOW_MS;
        reachedKeys.add(key);
      }
    }
    return {
      allowed: true,
      release: () => {
        for (const { key, limit } of limits) {
          const entry = this.entries.get(key);
          const index = entry?.attempts.indexOf(now) ?? -1;
          if (!entry || index < 0) continue;
          entry.attempts.splice(index, 1);
          if (entry.attempts.length < limit) {
            entry.blockedUntil = undefined;
            reachedKeys.delete(key);
          }
        }
      },
      clear: (key) => {
        this.entries.delete(key);
        reachedKeys.delete(key);
      },
      reached: (key) => reachedKeys.has(key),
    };
  }

  private waitMs(key: string, limit: number, now: number): number {
    const entry = this.entries.get(key);
    if (!entry) return 0;
    if (entry.blockedUntil !== undefined) {
      if (now < entry.blockedUntil) return entry.blockedUntil - now;
      this.entries.delete(key);
      return 0;
    }
    entry.attempts = entry.attempts.filter((at) => now - at < ATTEMPT_WINDOW_MS);
    return entry.attempts.length >= limit ? ATTEMPT_WINDOW_MS : 0;
  }

  private entry(key: string, now: number): Entry {
    let entry = this.entries.get(key);
    if (!entry) {
      if (this.entries.size >= this.maxKeys) this.evict(now);
      entry = { attempts: [], blockedUntil: undefined };
      this.entries.set(key, entry);
    }
    return entry;
  }

  /** Descarta las vencidas y, si no basta, las más antiguas. */
  private evict(now: number): void {
    for (const [key, { attempts, blockedUntil }] of this.entries) {
      const expired =
        blockedUntil !== undefined
          ? now >= blockedUntil
          : attempts.every((at) => now - at >= ATTEMPT_WINDOW_MS);
      if (expired) this.entries.delete(key);
    }
    for (const key of this.entries.keys()) {
      if (this.entries.size < this.maxKeys) break;
      this.entries.delete(key);
    }
  }
}
