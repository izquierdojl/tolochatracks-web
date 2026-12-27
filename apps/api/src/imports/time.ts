/** El mismo formato que admite `DateTime.tryParse` de Dart, que usa la app. */
const ISO =
  /^([+-]?\d{4,6})-?(\d\d)-?(\d\d)(?:[ T](\d\d)(?::?(\d\d)(?::?(\d\d)(?:[.,](\d+))?)?)?( ?[zZ]| ?([-+])(\d\d)(?::?(\d\d))?)?)?$/;

/**
 * Instante en microsegundos desde 1970. Sin zona se interpreta como UTC. Fuera de
 * los años que se pueden guardar sin perder precisión, no es válido.
 */
export function parseInstant(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const match = ISO.exec(value);
  if (!match) return null;
  const [, year, month, day, hour, minute, second, fraction, , sign, zoneHour, zoneMinute] = match;
  if (Number(year) < 1000) return null;
  const offset = sign
    ? (sign === "-" ? -1 : 1) * (Number(zoneHour) * 60 + Number(zoneMinute ?? 0))
    : 0;
  const millis = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour ?? 0),
    Number(minute ?? 0) - offset,
    Number(second ?? 0),
  );
  const micros = millis * 1000 + Number((fraction ?? "").padEnd(6, "0").slice(0, 6));
  return Number.isSafeInteger(micros) ? micros : null;
}
