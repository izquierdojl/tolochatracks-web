import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useSession } from "../auth/session.ts";
import { CalendarView } from "../components/tracks/CalendarView.tsx";
import { RouteList } from "../components/tracks/RouteList.tsx";
import { TotalsSummary } from "../components/tracks/TotalsSummary.tsx";
import { Field, LoadError, Loading, primaryButton, secondaryButton } from "../components/ui.tsx";
import { ACTIVITIES, ACTIVITY_LABELS } from "../tracks/activities.ts";
import { isDate, thisMonth, thisYear } from "../tracks/dates.ts";
import { apiFilters, type Filters, hasFilters, readFilters, withParams } from "../tracks/filters.ts";
import { useRouteList } from "../tracks/queries.ts";

type Change = (changes: Record<string, string | undefined>) => void;

/** La dirección solo cambia con una fecha completa: mientras se escribe no lo es. */
function DateField({
  label,
  value,
  error,
  onChange,
}: {
  label: string;
  value: string | undefined;
  error?: string | undefined;
  onChange: (value: string | undefined) => void;
}) {
  const [draft, setDraft] = useState(value ?? "");
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    setDraft(value ?? "");
  }
  return (
    <Field label={label} error={error}>
      {(props) => (
        <input
          {...props}
          type="date"
          value={draft}
          onChange={(event) => {
            const next = event.target.value;
            setDraft(next);
            if (next === "") onChange(undefined);
            else if (isDate(next)) onChange(next);
          }}
        />
      )}
    </Field>
  );
}

function FilterBar({
  filters,
  dates,
  timeZone,
  onChange,
}: {
  filters: Filters;
  /** El calendario no aplica las fechas. */
  dates: boolean;
  timeZone: string;
  onChange: Change;
}) {
  const range = ({ from, to }: { from: string; to: string }) =>
    onChange({ desde: from, hasta: to });
  return (
    <fieldset className="mt-4 flex flex-wrap items-end gap-3">
      <legend className="sr-only">Filtros</legend>
      <div className="w-full sm:w-48">
        <Field label="Actividad">
          {(props) => (
            <select
              {...props}
              value={filters.activity ?? ""}
              onChange={(event) => onChange({ actividad: event.target.value })}
            >
              <option value="">Todas</option>
              {ACTIVITIES.map((activity) => (
                <option key={activity} value={activity}>
                  {ACTIVITY_LABELS[activity]}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      {dates && (
        <>
          <div className="w-full sm:w-44">
            <DateField
              label="Desde"
              value={filters.from}
              onChange={(value) => onChange({ desde: value })}
            />
          </div>
          <div className="w-full sm:w-44">
            <DateField
              label="Hasta"
              value={filters.to}
              error={filters.inverted ? "No puede ser anterior a «Desde»" : undefined}
              onChange={(value) => onChange({ hasta: value })}
            />
          </div>
          <button
            type="button"
            className={secondaryButton}
            onClick={() => range(thisMonth(new Date(), timeZone))}
          >
            Este mes
          </button>
          <button
            type="button"
            className={secondaryButton}
            onClick={() => range(thisYear(new Date(), timeZone))}
          >
            Este año
          </button>
        </>
      )}
    </fieldset>
  );
}

function ListView({
  filters,
  timeZone,
  onClear,
}: {
  filters: Filters;
  timeZone: string;
  onClear: () => void;
}) {
  const query = useRouteList(apiFilters(filters));
  const totals = query.data?.pages[0]?.totales;

  if (query.isPending) return <Loading />;
  if (!query.data || !totals) {
    return (
      <div className="mt-4">
        <LoadError message={query.error?.message ?? ""} retry={() => void query.refetch()} />
      </div>
    );
  }
  if (totals.rutas === 0) {
    return hasFilters(filters) ? (
      <div className="mt-6 space-y-3">
        <p>Ninguna ruta cumple el filtro.</p>
        <button type="button" className={secondaryButton} onClick={onClear}>
          Quitar filtros
        </button>
      </div>
    ) : (
      <div className="mt-6 space-y-4">
        <p>Todavía no tienes rutas. Importa las que grabaste con la app o tus archivos GPX.</p>
        <p>
          <Link to="/importar" className={`${primaryButton} inline-block`}>
            Importar rutas
          </Link>
        </p>
      </div>
    );
  }
  return (
    <>
      <TotalsSummary totals={totals} label="Totales" />
      <RouteList query={query} timeZone={timeZone} grouped />
    </>
  );
}

const tab =
  "rounded-md px-3 py-1.5 aria-[current=page]:bg-brand aria-[current=page]:font-semibold aria-[current=page]:text-on-brand";

export function TracksPage() {
  const { data: account } = useSession();
  const [params, setParams] = useSearchParams();
  if (!account) return null;

  const filters = readFilters(params);
  const calendar = params.get("vista") === "calendario";
  const change: Change = (changes) => setParams(withParams(params, changes), { replace: true });
  const view = (name: string | undefined) => `?${withParams(params, { vista: name })}`;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Rutas</h1>
        <nav aria-label="Vista" className="flex rounded-lg border border-line-strong p-0.5">
          <Link to={view(undefined)} className={tab} aria-current={calendar ? undefined : "page"}>
            Lista
          </Link>
          <Link to={view("calendario")} className={tab} aria-current={calendar ? "page" : undefined}>
            Calendario
          </Link>
        </nav>
      </div>
      <FilterBar
        filters={filters}
        dates={!calendar}
        timeZone={account.zonaHoraria}
        onChange={change}
      />
      {calendar ? (
        <CalendarView activity={filters.activity} timeZone={account.zonaHoraria} />
      ) : (
        <ListView
          filters={filters}
          timeZone={account.zonaHoraria}
          onClear={() => change({ actividad: undefined, desde: undefined, hasta: undefined })}
        />
      )}
    </>
  );
}
