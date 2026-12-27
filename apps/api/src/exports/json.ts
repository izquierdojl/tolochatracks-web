// El formato 3 de la app: los campos de `Sesion.aJson`.
import type { TrackPoint } from "../calculations/types.ts";
import { BLOCK_POINTS, type ExportedRoute, isoInstant, routeIdentifier } from "./model.ts";

/** Sin los datos que el punto no tiene. */
const point = (p: TrackPoint) => ({
  lat: p.lat,
  lon: p.lon,
  t: isoInstant(p.time),
  ...(p.altitude === null ? {} : { alt: p.altitude }),
  ...(p.accuracy === null ? {} : { prec: p.accuracy }),
  ...(p.speed === null ? {} : { vel: p.speed }),
  ...(p.bearing === null ? {} : { rumbo: p.bearing }),
  ...(p.segment > 0 ? { seg: p.segment } : {}),
});

export function* jsonBlocks(route: ExportedRoute): Generator<string> {
  const head = JSON.stringify({
    formato: 3,
    id: routeIdentifier(route),
    actividad: route.activity,
    inicio: isoInstant(route.start),
    fin: isoInstant(route.end),
    // Segundos enteros, como los guarda la app.
    duracionSegundos: Math.trunc(route.activeTimeMs / 1000),
    exportada: false,
    // Campos añadidos, que la app ignora.
    ...(route.name === null ? {} : { nombre: route.name }),
    ...(route.notes === null ? {} : { notas: route.notes }),
    ...(route.tags.length ? { etiquetas: route.tags } : {}),
  });
  yield `${head.slice(0, -1)},"puntos":[`;
  for (let from = 0; from < route.points.length; from += BLOCK_POINTS) {
    const block = route.points.slice(from, from + BLOCK_POINTS).map((p) => JSON.stringify(point(p)));
    yield `${from ? "," : ""}\n${block.join(",\n")}`;
  }
  yield "\n]}\n";
}
