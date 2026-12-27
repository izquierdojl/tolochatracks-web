import { useState } from "react";
import { readMapProvider, saveMapProvider } from "../../tracks/preferences.ts";
import { MAP_PROVIDERS, type MapProviderId } from "../../tracks/providers.ts";
import type { Coordinates, usePath } from "../../tracks/queries.ts";
import { Field, LoadError, Loading } from "../ui.tsx";
import { TrackMap } from "./TrackMap.tsx";

export function MapSection({
  query,
  position,
}: {
  query: ReturnType<typeof usePath>;
  position: Coordinates | null;
}) {
  const [id, setId] = useState(readMapProvider);
  const provider = MAP_PROVIDERS.find((p) => p.id === id)!;
  const { data } = query;

  function content() {
    if (query.isPending) return <Loading />;
    if (!data) {
      return (
        <LoadError
          message="No se ha podido cargar el recorrido."
          retry={() => void query.refetch()}
        />
      );
    }
    const { inicio, fin } = data;
    if (!inicio || !fin) return <p>Esta ruta no tiene ningún recorrido que mostrar.</p>;
    // El mismo objeto en cada pintado: si no, el mapa se volvería a crear.
    const path = data as typeof data & { inicio: Coordinates; fin: Coordinates };
    return <TrackMap path={path} provider={provider} position={position} />;
  }

  return (
    <section aria-label="Mapa" className="mt-6">
      <div className="mb-2 max-w-60">
        <Field label="Fondo del mapa">
          {(props) => (
            <select
              {...props}
              value={id}
              onChange={(event) => {
                const next = event.target.value as MapProviderId;
                saveMapProvider(next);
                setId(next);
              }}
            >
              {MAP_PROVIDERS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      {content()}
      <p className="mt-2 text-sm text-muted">
        {provider.tiles
          ? `${provider.label} recibe tu dirección IP, la zona del mapa que ves y la dirección de esta web (${window.location.origin}). No recibe tu ruta, su trazado ni tu cuenta.`
          : "Sin mapas no se pide nada a otros servidores."}
      </p>
    </section>
  );
}
