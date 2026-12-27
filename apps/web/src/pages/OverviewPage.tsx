// El panel de estadísticas. El periodo, la cifra y los filtros viven en la
// dirección de la página.
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useId } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { Account } from "../auth/session.ts";
import { Distribution } from "../components/overview/Distribution.tsx";
import { OverviewChart } from "../components/overview/OverviewChart.tsx";
import { RecordList } from "../components/overview/RecordList.tsx";
import { Choice } from "../components/tracks/Choice.tsx";
import { TagFilter } from "../components/tracks/TagFilter.tsx";
import { Field, LoadError, Loading, primaryButton, secondaryButton } from "../components/ui.tsx";
import { ACTIVITIES, ACTIVITY_LABELS } from "../tracks/activities.ts";
import { knownTags, readFilters, withParams } from "../tracks/filters.ts";
import { zonedParts } from "../tracks/format.ts";
import {
  formatFigures,
  type Metric,
  METRICS,
  missingAltitude,
  type Period,
  PERIODS,
  periodTitle,
  readOverview,
  shiftPeriod,
} from "../tracks/overview.ts";
import { useOverview, useRecords, useTags } from "../tracks/queries.ts";

/** Hoy en la zona horaria de la cuenta. */
function todayIn(timeZone: string) {
  const { year, month, day } = zonedParts(new Date(), timeZone);
  const two = (value: number) => String(value).padStart(2, "0");
  return `${year}-${two(month)}-${two(day)}`;
}

const NAMES: Record<Period, [previous: string, next: string]> = {
  semana: ["Semana anterior", "Semana siguiente"],
  mes: ["Mes anterior", "Mes siguiente"],
  anual: ["Año anterior", "Año siguiente"],
};

export function OverviewPage({ account }: { account: Account }) {
  const timeZone = account.zonaHoraria;
  const [params, setParams] = useSearchParams();
  const today = todayIn(timeZone);
  const { period, date, metric, activity, tags: asked } = readOverview(params, today);
  const tags = useTags();
  const chosen = tags.data ? knownTags(readFilters(params), tags.data).tags : asked;
  // Hasta saber qué etiquetas existen no se sabe qué filtrar.
  const ready = !(asked.length > 0 && tags.isPending);
  const filters: Record<string, string | string[]> = {
    ...(activity ? { actividad: activity } : {}),
    ...(chosen.length ? { etiqueta: chosen.map(String) } : {}),
  };
  const overview = useOverview({ periodo: period, fecha: date, ...filters }, ready);
  const records = useRecords(filters, ready);
  const hint = useId();

  // Sobre la dirección actual y no la ya pintada: la navegación es una transición
  // y dos cambios seguidos perderían el primero.
  const change = (changes: Record<string, string | string[] | undefined>) =>
    setParams(withParams(new URLSearchParams(window.location.search), changes), { replace: true });
  const move = (count: -1 | 1) => {
    const next = shiftPeriod(period, date, count);
    change({ fecha: next === today ? undefined : next });
  };

  const { data } = overview;
  const empty = data?.sinFiltros.cuenta === 0;

  function figures() {
    if (overview.isError) {
      return (
        <div className="mt-4">
          <LoadError message={overview.error.message} retry={() => void overview.refetch()} />
        </div>
      );
    }
    if (!data) return <Loading />;
    const { totales, sinFiltros, actividades } = data;
    const distribution = actividades.length > 0 && (
      <Distribution activities={actividades} metric={metric} chosen={activity} />
    );
    if (sinFiltros.periodo === 0) return <p className="mt-6">No hay rutas en este periodo.</p>;
    if (totales.rutas === 0) {
      return (
        <>
          <div className="mt-6 space-y-3">
            <p>Ninguna ruta de este periodo cumple los filtros.</p>
            <button
              type="button"
              className={secondaryButton}
              onClick={() => change({ actividad: undefined, etiqueta: undefined })}
            >
              Quitar filtros
            </button>
          </div>
          {distribution}
        </>
      );
    }
    const missing = missingAltitude(totales);
    return (
      <>
        <dl
          aria-label="Totales"
          className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-line bg-surface-raised p-4 sm:grid-cols-5"
        >
          {formatFigures(totales, activity).map(([term, value]) => (
            <div key={term}>
              <dt className="text-sm text-muted">{term}</dt>
              <dd className="text-lg font-semibold">{value}</dd>
              {term === "Desnivel positivo" && missing && (
                <dd className="text-sm text-muted">{missing}</dd>
              )}
            </div>
          ))}
        </dl>
        <section aria-label="Evolución" className="mt-8">
          <h2 className="text-lg font-semibold">Evolución</h2>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <Choice<Metric>
              legend="Cifra"
              name="cifra"
              options={METRICS.map(([value, label]) => [value, label])}
              value={metric}
              onChange={(value) => change({ cifra: value === "distancia" ? undefined : value })}
              disabled={activity ? undefined : { option: "media", describedBy: hint }}
            />
            {!activity && (
              <p id={hint} className="text-sm text-muted">
                Elige una actividad para ver la media
              </p>
            )}
          </div>
          <OverviewChart data={data} metric={metric} activity={activity} />
        </section>
        {distribution}
      </>
    );
  }

  if (empty) {
    return (
      <>
        <h1 className="text-2xl font-bold">Panel</h1>
        <div className="mt-6 space-y-4">
          <p>
            Todavía no tienes rutas. Importa las que grabaste con la app o tus archivos GPX para ver
            aquí tus estadísticas.
          </p>
          <p>
            <Link to="/importar" className={`${primaryButton} inline-block`}>
              Importar rutas
            </Link>
          </p>
        </div>
      </>
    );
  }

  const [previous, next] = NAMES[period];
  return (
    <>
      <h1 className="text-2xl font-bold">Panel</h1>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <Choice<Period>
          legend="Periodo"
          name="periodo"
          options={PERIODS.map(([value, label]) => [value, label])}
          value={period}
          onChange={(value) => change({ periodo: value === "mes" ? undefined : value })}
        />
        <div className="w-full sm:w-48">
          <Field label="Actividad">
            {(props) => (
              <select
                {...props}
                value={activity ?? ""}
                onChange={(event) => {
                  const value = event.target.value;
                  // Sin actividad no hay media: la gráfica vuelve a la distancia.
                  change({
                    actividad: value,
                    ...(!value && metric === "media" ? { cifra: undefined } : {}),
                  });
                }}
              >
                <option value="">Todas</option>
                {ACTIVITIES.map((option) => (
                  <option key={option} value={option}>
                    {ACTIVITY_LABELS[option]}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
        <TagFilter
          tags={tags.data ?? []}
          chosen={chosen}
          onChange={(value) => change({ etiqueta: value.map(String) })}
        />
      </div>
      <div className="mt-4 flex items-center justify-between gap-2">
        <button type="button" className={secondaryButton} onClick={() => move(-1)}>
          <ChevronLeft aria-hidden="true" className="size-5" />
          <span className="sr-only">{previous}</span>
        </button>
        <h2 aria-live="polite" className="text-center text-lg font-semibold">
          {periodTitle(period, date)}
        </h2>
        <button type="button" className={secondaryButton} onClick={() => move(1)}>
          <ChevronRight aria-hidden="true" className="size-5" />
          <span className="sr-only">{next}</span>
        </button>
      </div>
      {/* Mientras llega otro periodo, las cifras son las anteriores: se ven atenuadas. */}
      <div
        aria-busy={overview.isPlaceholderData}
        className={overview.isPlaceholderData ? "opacity-50" : undefined}
      >
        {figures()}
      </div>
      {/* Hasta saber si la cuenta tiene rutas no se muestran, para no enseñar un bloque vacío. */}
      {!overview.isPending && (
        <section aria-label="Récords de siempre" className="mt-8">
          <h2 className="text-lg font-semibold">Récords de siempre</h2>
          {records.isError ? (
            <div className="mt-2">
              <LoadError message={records.error.message} retry={() => void records.refetch()} />
            </div>
          ) : records.data ? (
            <RecordList records={records.data} timeZone={timeZone} />
          ) : (
            <Loading />
          )}
        </section>
      )}
    </>
  );
}
