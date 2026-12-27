// Rutas ficticias para comparar los cálculos con los de la app. Se generan con una
// semilla fija, en el formato JSON de TolochaTracks. Ningún recorrido es real.

export interface ReferencePoint {
  lat: number;
  lon: number;
  t: string;
  alt?: number;
  prec?: number;
  vel?: number;
  rumbo?: number;
  seg?: number;
}

export interface ReferenceRoute {
  formato: number;
  id: string;
  actividad: string;
  inicio: string;
  fin: string;
  duracionSegundos: number;
  exportada: boolean;
  puntos: ReferencePoint[];
}

/** mulberry32: el mismo resultado en cada ejecución. */
function random(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const METERS_PER_DEGREE = 111_195;
const START = Date.UTC(2026, 2, 14, 7, 30, 0);

/** Instante en ISO con microsegundos, como los escribe la app. */
export function iso(micros: number): string {
  const millis = Math.floor(micros / 1000);
  const rest = micros - millis * 1000;
  const text = new Date(millis).toISOString();
  return rest ? `${text.slice(0, -1)}${String(rest).padStart(3, "0")}Z` : text;
}

interface Options {
  activity: string;
  seed: number;
  points: number;
  /** m/s */
  speed: number;
  /** Segundos entre puntos. */
  interval?: number;
  format?: number;
  startMicros?: number;
  altitude?: boolean;
  velocity?: boolean;
  accuracy?: (i: number, next: () => number) => number;
  /** Índices en los que empieza un tramo, con la duración de la pausa y lo desplazado. */
  pauses?: Record<number, { seconds: number; meters: number }>;
  /** Puntos desplazados de golpe, en metros. */
  jumps?: Record<number, number>;
  /** Intervalos de índices sin avanzar: solo ruido alrededor del sitio. */
  stops?: [number, number][];
}

function build(id: string, options: Options): ReferenceRoute {
  const next = random(options.seed);
  const {
    interval = 2,
    format = 3,
    altitude = true,
    velocity = true,
    pauses = {},
    jumps = {},
    stops = [],
    accuracy = () => 3 + next() * 8,
  } = options;
  const start = START * 1000 + (options.startMicros ?? 0) + options.seed * 86_400_000_000;
  let time = start + 1_500_000;
  let north = 0;
  let east = 0;
  let heading = next() * 360;
  let segment = 0;
  let active = 0;
  let height = 420 + next() * 200;
  const points: ReferencePoint[] = [];

  for (let i = 0; i < options.points; i++) {
    const pause = pauses[i];
    const stopped = stops.some(([from, to]) => i >= from && i < to);
    // Ritmo variable, para que haya parciales más rápidos y más lentos.
    const speed = stopped ? 0 : options.speed * (0.75 + 0.5 * next() + 0.2 * Math.sin(i / 40));
    if (i > 0) {
      const step = Math.round(interval * 1_000_000 + (next() - 0.5) * 200_000);
      if (pause) {
        time += pause.seconds * 1_000_000;
        segment += 1;
        north += pause.meters;
      } else {
        time += step;
        active += step;
        heading += (next() - 0.5) * 20;
        const length = speed * (step / 1_000_000);
        north += length * Math.cos((heading * Math.PI) / 180);
        east += length * Math.sin((heading * Math.PI) / 180);
      }
      height += (next() - 0.48) * 1.5 + Math.sin(i / 60) * 0.4;
    }
    const noise = stopped ? 1.5 : 0.4;
    const lat = 41 + (north + (jumps[i] ?? 0) + (next() - 0.5) * noise) / METERS_PER_DEGREE;
    const lon =
      -0.3 +
      (east + (next() - 0.5) * noise) / (METERS_PER_DEGREE * Math.cos((41 * Math.PI) / 180));
    const point: ReferencePoint = {
      lat: Number(lat.toFixed(7)),
      lon: Number(lon.toFixed(7)),
      t: iso(time),
    };
    if (altitude) point.alt = Number(height.toFixed(1));
    point.prec = Number(accuracy(i, next).toFixed(1));
    if (velocity) {
      point.vel = Number((stopped ? next() * 0.3 : speed * (0.9 + 0.2 * next())).toFixed(2));
      point.rumbo = Number((((heading % 360) + 360) % 360).toFixed(1));
    }
    if (segment && format >= 3) point.seg = segment;
    points.push(point);
  }

  return {
    formato: format,
    id,
    actividad: options.activity,
    inicio: iso(start),
    fin: iso(time + 2_250_000),
    duracionSegundos: Math.floor(active / 1_000_000) + 3,
    exportada: false,
    puntos: points,
  };
}

export function referenceRoutes(): Record<string, ReferenceRoute> {
  const cases: Record<string, Options> = {
    correr: { activity: "correr", seed: 1, points: 700, speed: 3 },
    caminar: { activity: "caminar", seed: 2, points: 600, speed: 1.4, interval: 3 },
    senderismo: { activity: "senderismo", seed: 3, points: 800, speed: 1.2, interval: 5 },
    bicicleta: { activity: "bicicleta", seed: 4, points: 900, speed: 7, interval: 5 },
    otras: { activity: "otras", seed: 5, points: 400, speed: 15 },
    pausas: {
      activity: "correr",
      seed: 6,
      points: 500,
      speed: 3,
      pauses: { 120: { seconds: 300, meters: 800 }, 340: { seconds: 45, meters: 60 } },
    },
    precision: {
      activity: "caminar",
      seed: 7,
      points: 400,
      speed: 1.5,
      accuracy: (i, next) =>
        i % 17 === 0 ? 40 : i % 11 === 0 ? 40.1 : i % 7 === 0 ? 65 : 4 + next() * 10,
    },
    saltos: {
      activity: "correr",
      seed: 8,
      points: 400,
      speed: 3,
      jumps: { 50: 400, 51: 410, 180: -900, 300: 25 },
    },
    parada: { activity: "senderismo", seed: 9, points: 500, speed: 1.3, stops: [[150, 350]] },
    sin_altitud: { activity: "bicicleta", seed: 10, points: 400, speed: 6, altitude: false },
    sin_velocidad: {
      activity: "correr",
      seed: 11,
      points: 600,
      speed: 3,
      velocity: false,
      pauses: { 250: { seconds: 90, meters: 0 } },
      stops: [[400, 440]],
    },
    formato_2: {
      activity: "caminar",
      seed: 12,
      points: 400,
      speed: 1.4,
      format: 2,
      pauses: {
        90: { seconds: 61, meters: 100 },
        200: { seconds: 60, meters: 40 },
        300: { seconds: 600, meters: 500 },
      },
    },
    microsegundos: {
      activity: "correr",
      seed: 13,
      points: 500,
      speed: 3.2,
      interval: 1,
      startMicros: 123_457,
      velocity: false,
    },
    dos_puntos: { activity: "otras", seed: 14, points: 2, speed: 10, interval: 15 },
    sin_movimiento: {
      activity: "caminar",
      seed: 15,
      points: 120,
      speed: 1,
      stops: [[0, 120]],
    },
    larga: { activity: "bicicleta", seed: 16, points: 1100, speed: 7.5, interval: 7 },
  };
  return Object.fromEntries(
    Object.entries(cases).map(([name, options]) => [name, build(`ficticia-${name}`, options)]),
  );
}
