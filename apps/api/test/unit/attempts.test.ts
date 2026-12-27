import { describe, expect, it } from "vitest";
import {
  addressKey,
  ATTEMPT_WINDOW_MS,
  AttemptLimiter,
  LIMIT_PER_ACCOUNT,
  LIMIT_PER_ADDRESS,
} from "../../src/auth/attempts.ts";

const MINUTE = 60_000;

function setup() {
  let time = Date.parse("2026-05-01T10:00:00Z");
  const limiter = new AttemptLimiter({ now: () => new Date(time) });
  const attempt = (email = "ana@example.org", address = "203.0.113.1") =>
    limiter.reserve([
      { key: `${email}|${address}`, limit: LIMIT_PER_ACCOUNT },
      { key: address, limit: LIMIT_PER_ADDRESS },
    ]);
  const succeed = (email = "ana@example.org", address = "203.0.113.1") => {
    const reservation = attempt(email, address);
    if (reservation.allowed) {
      reservation.release();
      reservation.clear(`${email}|${address}`);
    }
    return reservation.allowed;
  };
  return { limiter, attempt, succeed, advance: (ms: number) => (time += ms) };
}

const times = <T>(n: number, fn: (i: number) => T) => Array.from({ length: n }, (_, i) => fn(i));

describe("Límite de intentos fallidos", () => {
  it("Demasiados fallos con un correo: tras 5 se espera, con el tiempo que falta", () => {
    const { attempt, advance } = setup();
    expect(times(5, () => attempt().allowed)).toEqual(times(5, () => true));
    advance(5 * MINUTE);

    expect(attempt()).toEqual({ allowed: false, retryAfterSeconds: 600 });
  });

  it("Demasiados fallos desde una IP: tras 30 se rechaza cualquier correo", () => {
    const { attempt } = setup();
    times(30, (i) => expect(attempt(`p${i}@example.org`).allowed).toBe(true));

    expect(attempt("nueva@example.org").allowed).toBe(false);
  });

  it("Otra persona no queda bloqueada: desde otra IP puede entrar", () => {
    const { attempt, succeed } = setup();
    times(6, () => attempt());

    expect(succeed("ana@example.org", "198.51.100.7")).toBe(true);
  });

  it("Fin de la espera: pasa a los 15 minutos aunque se haya seguido intentando", () => {
    const { attempt, advance } = setup();
    times(5, () => attempt());
    times(14, () => {
      advance(MINUTE);
      expect(attempt().allowed).toBe(false);
    });
    advance(MINUTE);

    expect(attempt().allowed).toBe(true);
  });

  it("Entrada correcta antes del límite: 4 fallos, entrada y 4 fallos sin espera", () => {
    const { attempt, succeed } = setup();
    times(4, () => attempt());
    expect(succeed()).toBe(true);

    expect(times(4, () => attempt().allowed)).toEqual(times(4, () => true));
    expect(succeed()).toBe(true);
  });

  it("Intentos simultáneos: de 20 reservas a la vez solo se admiten 5", () => {
    const { attempt } = setup();

    expect(times(20, () => attempt()).filter((r) => r.allowed)).toHaveLength(5);
  });

  it("acertar no borra los demás fallos de la IP", () => {
    const { attempt, succeed } = setup();
    times(29, (i) => attempt(`p${i}@example.org`));
    succeed();

    expect(attempt("otra@example.org").allowed).toBe(true);
    expect(attempt("una-mas@example.org").allowed).toBe(false);
  });

  it("los fallos de hace más de 15 minutos no cuentan", () => {
    const { attempt, advance } = setup();
    times(4, () => attempt());
    advance(ATTEMPT_WINDOW_MS);

    expect(times(5, () => attempt().allowed)).toEqual(times(5, () => true));
  });

  it("agrupa las IPv6 por /64 y reconoce las IPv4 mapeadas", () => {
    expect(addressKey("2001:db8:1:2:aaaa::1")).toBe(addressKey("2001:0db8:0001:0002::ffff"));
    expect(addressKey("2001:db8:1:2::1")).not.toBe(addressKey("2001:db8:1:3::1"));
    expect(addressKey("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(addressKey("::ffff:203.0.113.9")).toBe("203.0.113.9");
    expect(addressKey("203.0.113.9")).toBe("203.0.113.9");
  });

  it("no supera el máximo de claves: descarta las vencidas y después las más antiguas", () => {
    let time = 0;
    const limiter = new AttemptLimiter({ now: () => new Date(time), maxKeys: 3 });
    const fail = (key: string) => limiter.reserve([{ key, limit: 1 }]).allowed;
    fail("vencida");
    time = ATTEMPT_WINDOW_MS;
    ["a", "b", "c"].forEach(fail);
    expect(limiter.size).toBe(3);

    fail("d");

    expect(limiter.size).toBe(3);
    expect(fail("b")).toBe(false);
    expect(fail("a")).toBe(true);
  });
});
