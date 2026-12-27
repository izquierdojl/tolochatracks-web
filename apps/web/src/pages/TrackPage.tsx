import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiError } from "../api/client.ts";
import { useSession } from "../auth/session.ts";
import { Charts } from "../components/tracks/Charts.tsx";
import { Downloads } from "../components/tracks/Downloads.tsx";
import { MapSection } from "../components/tracks/MapSection.tsx";
import { Splits } from "../components/tracks/Splits.tsx";
import { LoadError, Loading } from "../components/ui.tsx";
import { ACTIVITY_ICONS, ACTIVITY_LABELS, usesPace } from "../tracks/activities.ts";
import {
  formatDateTime,
  formatDistance,
  formatDuration,
  formatElevation,
  formatMeters,
  formatPace,
  formatSpeed,
  formatTime,
  type SplitConfig,
} from "../tracks/format.ts";
import { readSplitConfig, saveSplitConfig } from "../tracks/preferences.ts";
import { type Coordinates, type Statistics, usePath, useStatistics } from "../tracks/queries.ts";

const back = (
  <Link to="/rutas" className="text-brand underline">
    Volver al historial
  </Link>
);

function NotFound() {
  return (
    <>
      <h1 className="text-2xl font-bold">La ruta no existe</h1>
      <p className="mt-3">{back}</p>
    </>
  );
}

/** Todas las que muestra la app, con sus formatos. */
function figures({ ruta, resumen }: Statistics, timeZone: string): [string, string][] {
  const pace = usesPace(ruta.actividad);
  const hasAltitude =
    resumen.altitudMinimaMetros !== null && resumen.altitudMaximaMetros !== null;
  const elevation = (sign: string, meters: number) =>
    hasAltitude ? `${sign}${formatElevation(meters)}` : "—";
  return [
    ["Distancia", formatDistance(resumen.distanciaMetros)],
    [
      pace ? "Ritmo medio" : "Velocidad media",
      pace ? formatPace(resumen.velocidadMedia) : formatSpeed(resumen.velocidadMedia),
    ],
    ["Tiempo activo", formatDuration(resumen.tiempoActivoSegundos)],
    ["Tiempo total", formatDuration(resumen.tiempoTotalSegundos)],
    [
      "Velocidad máxima",
      resumen.velocidadMaxima > 0 ? formatSpeed(resumen.velocidadMaxima) : "—",
    ],
    ["Media total", formatSpeed(resumen.velocidadMediaTotal)],
    ["En movimiento", formatSpeed(resumen.velocidadMediaMovimiento)],
    ["Desnivel positivo", elevation("+", resumen.desnivelPositivoMetros)],
    ["Desnivel negativo", elevation("−", resumen.desnivelNegativoMetros)],
    ["Altitud mínima", formatMeters(resumen.altitudMinimaMetros)],
    ["Altitud máxima", formatMeters(resumen.altitudMaximaMetros)],
    ["Inicio", formatTime(ruta.inicio, timeZone)],
    ["Fin", formatTime(ruta.fin, timeZone)],
    ["Puntos GPS", String(resumen.puntosValidos)],
  ];
}

function Track({ id, timeZone }: { id: string; timeZone: string }) {
  const [config, setConfig] = useState(readSplitConfig);
  const [position, setPosition] = useState<Coordinates | null>(null);
  const path = usePath(id);
  const statistics = useStatistics(id, config);
  const { data } = statistics;

  const missing = [path.error, statistics.error].some(
    (error) => error instanceof ApiError && error.status === 404,
  );
  if (missing) return <NotFound />;

  const choose = (next: SplitConfig) => {
    saveSplitConfig(next);
    setConfig(next);
  };
  const retry = () => void statistics.refetch();
  const activity = data?.ruta.actividad;
  const Icon = activity && ACTIVITY_ICONS[activity];

  return (
    <>
      <p>{back}</p>
      <header className="mt-2 flex items-center gap-3">
        {Icon && <Icon aria-hidden="true" className="size-8 shrink-0 text-brand" />}
        <div className="min-w-0">
          <h1 className="text-2xl font-bold wrap-anywhere">
            {data ? (data.ruta.nombre ?? ACTIVITY_LABELS[data.ruta.actividad]) : "Ruta"}
          </h1>
          {data && (
            <p className="text-muted">
              {ACTIVITY_LABELS[data.ruta.actividad]} ·{" "}
              {formatDateTime(data.ruta.inicio, timeZone)}
            </p>
          )}
        </div>
      </header>
      <Downloads id={id} origin={data?.ruta.origen} />
      <MapSection query={path} position={position} />
      {statistics.isPending && !data && <Loading />}
      {statistics.isError && !data && (
        <div className="mt-6">
          <LoadError message={statistics.error.message} retry={retry} />
        </div>
      )}
      {data && (
        <>
          <dl
            aria-label="Cifras"
            className="mt-6 grid grid-cols-2 gap-3 rounded-xl border border-line bg-surface-raised p-4 sm:grid-cols-3 lg:grid-cols-4"
          >
            {figures(data, timeZone).map(([term, value]) => (
              <div key={term}>
                <dt className="text-sm text-muted">{term}</dt>
                <dd className="text-lg font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          <Charts statistics={data} onPosition={setPosition} />
          <Splits
            config={config}
            onChange={choose}
            data={data}
            error={statistics.error}
            retry={retry}
            pace={usesPace(data.ruta.actividad)}
          />
        </>
      )}
    </>
  );
}

const MAX_ID = 4_294_967_295;

export function TrackPage() {
  const { id = "" } = useParams();
  const { data: account } = useSession();
  if (!account) return null;
  if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > MAX_ID) return <NotFound />;
  return <Track key={id} id={id} timeZone={account.zonaHoraria} />;
}
