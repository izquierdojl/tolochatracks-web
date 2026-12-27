// El recorrido sobre un mapa de Leaflet. Solo la capa de teselas pide algo a otro
// dominio: con «Sin mapas» no se crea.
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import type { Coordinates, Path } from "../../tracks/queries.ts";
import type { MapProvider, MapProviderId } from "../../tracks/providers.ts";
import "./map.css";

const MAX_ZOOM = 19;

const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4l13 8-13 8z"/></svg>';
const FLAG =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h2v1h12l-3 5 3 5H7v7H5z"/></svg>';

/** Inicio y fin, con icono y texto. Uno encima y otro debajo, por si coinciden. */
const endpoint = (kind: "start" | "end", svg: string, text: string, at: Coordinates) =>
  L.marker(at, {
    interactive: false,
    keyboard: false,
    icon: L.divIcon({
      className: "route-marker-box",
      iconSize: [0, 0],
      html: `<span class="route-marker route-marker-${kind}">${svg}${text}</span>`,
    }),
  });

export function TrackMap({
  path,
  provider,
  position,
}: {
  path: Path & { inicio: Coordinates; fin: Coordinates };
  provider: MapProvider;
  /** El lugar de la muestra que se recorre en una gráfica. */
  position: Coordinates | null;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const cursor = useRef<L.CircleMarker | null>(null);
  const [failed, setFailed] = useState<MapProviderId | null>(null);

  useEffect(() => {
    const created = L.map(box.current!, {
      zoomControl: false,
      scrollWheelZoom: false,
      minZoom: 2,
      maxZoom: MAX_ZOOM,
    });
    map.current = created;
    created.attributionControl.setPrefix(false);
    L.control.zoom({ zoomInTitle: "Ampliar", zoomOutTitle: "Alejar" }).addTo(created);
    // La rueda no atrapa el desplazamiento de la página hasta que se pulsa el mapa.
    created.on("click focus", () => created.scrollWheelZoom.enable());
    created.on("mouseout blur", () => created.scrollWheelZoom.disable());

    const points = [path.inicio, path.fin, ...path.tramos.flat()];
    created.fitBounds(L.latLngBounds(points), { padding: [32, 32], maxZoom: 16 });
    const segments = path.tramos.filter((segment) => segment.length > 1);
    for (const segment of segments) {
      L.polyline(segment, { className: "route-edge", weight: 8, interactive: false }).addTo(created);
    }
    for (const segment of segments) {
      L.polyline(segment, { className: "route-line", weight: 4.5, interactive: false }).addTo(
        created,
      );
    }
    endpoint("start", PLAY, "Inicio", path.inicio).addTo(created);
    endpoint("end", FLAG, "Fin", path.fin).addTo(created);

    return () => {
      created.remove();
      map.current = null;
      cursor.current = null;
    };
  }, [path]);

  useEffect(() => {
    const { tiles, id } = provider;
    if (!tiles || !map.current) return;
    const link = `<a href="${tiles.licenseUrl}" target="_blank" rel="noreferrer">${tiles.attribution}</a>`;
    const layer = L.tileLayer(tiles.url, {
      attribution: link,
      maxNativeZoom: tiles.maxNativeZoom,
      maxZoom: MAX_ZOOM,
      ...(tiles.subdomains ? { subdomains: tiles.subdomains } : {}),
    });
    layer.on("tileerror", () => setFailed(id));
    layer.on("tileload", () => setFailed(null));
    layer.addTo(map.current);
    return () => void layer.remove();
  }, [provider, path]);

  // Se mueve un marcador ya creado: nada más se vuelve a dibujar.
  useEffect(() => {
    if (!map.current) return;
    if (!position) {
      cursor.current?.remove();
      return;
    }
    cursor.current ??= L.circleMarker(position, {
      className: "route-position",
      radius: 8,
      interactive: false,
    });
    cursor.current.setLatLng(position).addTo(map.current);
  }, [position, path]);

  return (
    <>
      {failed === provider.id && (
        <p role="status" className="mb-2 rounded-lg border-2 border-brand p-2 text-sm">
          No se ha podido cargar el fondo del mapa. El recorrido sigue visible.
        </p>
      )}
      <div
        ref={box}
        role="region"
        aria-label="Mapa del recorrido"
        className="track-map isolate h-72 w-full rounded-xl border border-line sm:h-96"
      />
    </>
  );
}
