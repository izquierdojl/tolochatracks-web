const DECIMAL = /^\s*[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?\s*$/;
/** Más allá no es una altitud, y rompería las cifras. */
const MAX_ALTITUDE_METERS = 100_000;

/** Número finito, escrito como número o como texto. */
export function parseNumber(value: unknown): number | null {
  const number =
    typeof value === "number"
      ? value
      : typeof value === "string" && DECIMAL.test(value)
        ? Number(value)
        : Number.NaN;
  return Number.isFinite(number) ? number : null;
}

export function parseAltitude(value: unknown): number | null {
  const altitude = parseNumber(value);
  return altitude !== null && Math.abs(altitude) <= MAX_ALTITUDE_METERS ? altitude : null;
}

export function parseCoordinates(lat: unknown, lon: unknown): { lat: number; lon: number } | null {
  const latitude = parseNumber(lat);
  const longitude = parseNumber(lon);
  if (latitude === null || longitude === null) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { lat: latitude, lon: longitude };
}
