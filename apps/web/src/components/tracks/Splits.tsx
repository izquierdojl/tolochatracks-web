import { TrendingDown, Trophy } from "lucide-react";
import { useState } from "react";
import {
  formatDistanceShort,
  formatDuration,
  formatMeters,
  formatMetersShort,
  formatPaceShort,
  formatSpeedShort,
  type SplitConfig,
  splitLabel,
  type SplitMode,
  stepLabel,
} from "../../tracks/format.ts";
import { DEFAULT_STEPS, SPLIT_STEPS } from "../../tracks/preferences.ts";
import type { Split, Statistics } from "../../tracks/queries.ts";
import { control, LoadError, secondaryButton } from "../ui.tsx";
import { Choice } from "./Choice.tsx";

const VISIBLE = 10;
const MODES: [SplitMode, string][] = [
  ["distancia", "Por distancia"],
  ["tiempo", "Por tiempo"],
];

function Highlight({ kind }: { kind: Split["destacado"] }) {
  if (!kind) return null;
  const [Icon, text] =
    kind === "masRapido" ? [Trophy, "Más rápido"] : [TrendingDown, "Más lento"];
  return (
    <span title={text}>
      <Icon aria-hidden="true" className="inline size-4 text-brand" />
      <span className="sr-only">{text}</span>
    </span>
  );
}

function Table({
  splits,
  config,
  pace,
}: {
  splits: Split[];
  config: SplitConfig;
  pace: boolean;
}) {
  const [all, setAll] = useState(false);
  const complete = splits.filter((split) => split.completo);
  const fastest = Math.max(...(complete.length ? complete : splits).map((s) => s.velocidadMedia));
  const altitude = splits.some((split) => split.altitudMediaMetros !== null);
  const highlighted = splits.some((split) => split.destacado);
  const shown = all ? splits : splits.slice(0, VISIBLE);
  const cell = "px-1 py-2 text-right tabular-nums";
  const header = "px-1 py-1 text-right font-semibold";

  return (
    <>
      <p className="mt-2 text-sm text-muted">
        Cada {stepLabel(config)} · {splits.length} {splits.length === 1 ? "tramo" : "tramos"}
      </p>
      <table className="mt-2 w-full text-sm">
        <caption className="sr-only">Parciales cada {stepLabel(config)}</caption>
        <thead className="text-muted">
          <tr>
            <th scope="col" className="px-1 py-1 text-left font-semibold">
              Tramo
            </th>
            <td aria-hidden="true" className="hidden w-2/5 sm:table-cell" />
            <th scope="col" className={header}>
              Tiempo
            </th>
            <th scope="col" className={header}>
              {pace ? "Ritmo (min/km)" : "Vel. (km/h)"}
            </th>
            {altitude && (
              <th scope="col" className={header}>
                Alt. (m)
              </th>
            )}
            <th scope="col" className="w-7">
              <span className="sr-only">Destacado</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {shown.map((split) => (
            <tr key={split.numero} className="border-t border-line">
              <th scope="row" className="px-1 py-2 text-left font-semibold">
                {splitLabel(config, split.numero, split.completo)}
                {!split.completo && (
                  <span className="block text-xs font-normal text-muted">
                    {config.mode === "distancia"
                      ? formatDistanceShort(split.distanciaMetros)
                      : formatDuration(split.duracionSegundos)}
                  </span>
                )}
              </th>
              <td aria-hidden="true" className="hidden px-2 sm:table-cell">
                <svg className="h-1.5 w-full rounded bg-line">
                  <rect
                    height="100%"
                    width={`${fastest > 0 ? Math.min(split.velocidadMedia / fastest, 1) * 100 : 0}%`}
                    className="fill-route"
                  />
                </svg>
              </td>
              <td className={cell}>{formatDuration(split.duracionSegundos)}</td>
              <td className={cell}>
                {pace
                  ? formatPaceShort(split.velocidadMedia)
                  : formatSpeedShort(split.velocidadMedia)}
              </td>
              {altitude && (
                <td className={cell}>{formatMetersShort(split.altitudMediaMetros)}</td>
              )}
              <td className="text-center">
                <Highlight kind={split.destacado} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {highlighted && (
        <p className="mt-2 flex flex-wrap gap-x-4 text-sm text-muted">
          <span>
            <Trophy aria-hidden="true" className="mr-1 inline size-4" />
            Más rápido
          </span>
          <span>
            <TrendingDown aria-hidden="true" className="mr-1 inline size-4" />
            Más lento
          </span>
        </p>
      )}
      {splits.length > VISIBLE && (
        <button type="button" className={`${secondaryButton} mt-2`} onClick={() => setAll(!all)}>
          {all
            ? "Ver menos"
            : splits.length === VISIBLE + 1
              ? "Ver el 1 restante"
              : `Ver los ${splits.length - VISIBLE} restantes`}
        </button>
      )}
    </>
  );
}

export function Splits({
  config,
  onChange,
  data,
  error,
  retry,
  pace,
}: {
  /** El paso elegido. */
  config: SplitConfig;
  onChange: (config: SplitConfig) => void;
  /** Las cifras cargadas, que pueden ser todavía las del paso anterior. */
  data: Statistics & { config: SplitConfig };
  error: Error | null;
  retry: () => void;
  pace: boolean;
}) {
  function content() {
    if (error) return <LoadError message={error.message} retry={retry} />;
    if (data.parcialesOmitidos) {
      const suggested = data.pasoSugerido;
      return (
        <div className="mt-2 space-y-2">
          <p>Con este paso saldrían más de 5.000 parciales y no se muestran.</p>
          {suggested ? (
            <button
              type="button"
              className={secondaryButton}
              onClick={() => onChange({ mode: data.config.mode, step: suggested })}
            >
              Ver cada {stepLabel({ mode: data.config.mode, step: suggested })}
            </button>
          ) : (
            <p>Ningún paso de este modo cabe.</p>
          )}
        </div>
      );
    }
    if (!data.parciales.length) {
      return (
        <p className="mt-2">
          {data.config.mode === "distancia"
            ? `No hay distancia suficiente para calcular parciales (mínimo ${formatMeters(20)}).`
            : "No hay tiempo activo suficiente para calcular parciales (mínimo 10 s)."}
        </p>
      );
    }
    return (
      <Table
        key={`${data.config.mode}-${data.config.step}`}
        splits={data.parciales}
        config={data.config}
        pace={pace}
      />
    );
  }

  return (
    <section aria-label="Parciales" className="mt-6">
      <h2 className="text-lg font-semibold">Parciales</h2>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Choice
          legend="Tipo de parciales"
          name="parciales"
          options={MODES}
          value={config.mode}
          onChange={(mode) => onChange({ mode, step: DEFAULT_STEPS[mode] })}
        />
        <label className="flex items-center gap-2">
          Cada
          <select
            className={control}
            value={config.step}
            onChange={(event) => onChange({ ...config, step: Number(event.target.value) })}
          >
            {SPLIT_STEPS[config.mode].map((step) => (
              <option key={step} value={step}>
                {stepLabel({ mode: config.mode, step })}
              </option>
            ))}
          </select>
        </label>
      </div>
      {content()}
    </section>
  );
}
