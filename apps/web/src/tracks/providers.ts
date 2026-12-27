// Los proveedores de `proveedor_mapas.dart` de la app.
export type MapProviderId = "osm" | "topo" | "cyclosm" | "ninguno";

export interface MapProvider {
  id: MapProviderId;
  label: string;
  /** Sin dirección no hay fondo: no se pide nada. */
  tiles: {
    url: string;
    subdomains: string;
    maxNativeZoom: number;
    attribution: string;
    licenseUrl: string;
  } | null;
}

export const MAP_PROVIDERS: MapProvider[] = [
  {
    id: "osm",
    label: "OpenStreetMap",
    tiles: {
      url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      subdomains: "",
      maxNativeZoom: 19,
      attribution: "© OpenStreetMap contributors",
      licenseUrl: "https://www.openstreetmap.org/copyright",
    },
  },
  {
    id: "topo",
    label: "OpenTopoMap",
    tiles: {
      url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
      subdomains: "abc",
      maxNativeZoom: 17,
      attribution: "© OpenTopoMap · © OpenStreetMap contributors",
      licenseUrl: "https://opentopomap.org/about",
    },
  },
  {
    id: "cyclosm",
    label: "CyclOSM",
    tiles: {
      url: "https://{s}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png",
      subdomains: "abc",
      maxNativeZoom: 19,
      attribution: "© CyclOSM · © OpenStreetMap contributors",
      licenseUrl: "https://www.cyclosm.org",
    },
  },
  { id: "ninguno", label: "Sin mapas", tiles: null },
];
