import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { type RouteView, useSession } from "../auth/session.ts";
import { CalendarView } from "../components/tracks/CalendarView.tsx";
import { RouteList, type RouteLayout } from "../components/tracks/RouteList.tsx";
import { SearchField } from "../components/tracks/SearchField.tsx";
import { SelectionBar } from "../components/tracks/SelectionBar.tsx";
import { TagFilter } from "../components/tracks/TagFilter.tsx";
import { TotalsSummary } from "../components/tracks/TotalsSummary.tsx";
import { TrashNotice } from "../components/tracks/TrashNotice.tsx";
import { YearView } from "../components/tracks/YearView.tsx";
import {
  Field,
  LoadError,
  Loading,
  primaryButton,
  secondaryButton,
  viewTab,
} from "../components/ui.tsx";
import { ACTIVITIES, ACTIVITY_LABELS } from "../tracks/activities.ts";
import { isDate, thisMonth, thisYear } from "../tracks/dates.ts";
import {
  apiFilters,
  commonFilters,
  type Filters,
  hasFilters,
  knownTags,
  readFilters,
  withParams,
} from "../tracks/filters.ts";
import { type CountedTag, useRouteList, useTags } from "../tracks/queries.ts";
import { present, routeCount, selectAll, type Selection, toggle } from "../tracks/selection.ts";
import { historyView } from "../tracks/views.ts";

type Change = (changes: Record<string, string | string[] | undefined>) => void;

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
  tags,
  onChange,
}: {
  filters: Filters;
  tags: CountedTag[];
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
      <div className="w-full sm:w-64">
        <SearchField value={filters.text} onChange={(value) => onChange({ texto: value })} />
      </div>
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
      <TagFilter
        tags={tags}
        chosen={filters.tags}
        onChange={(chosen) => onChange({ etiqueta: chosen.map(String) })}
      />
    </fieldset>
  );
}

const NOTHING: Selection = { ids: [], limited: false };

/** La lista y las tarjetas: solo cambia cómo se dibujan las rutas. */
function ListView({
  layout,
  filters,
  timeZone,
  onClear,
  onTrashed,
}: {
  layout: RouteLayout;
  filters: Filters;
  timeZone: string;
  onClear: () => void;
  onTrashed: (ids: number[]) => void;
}) {
  const requested = apiFilters(filters);
  const query = useRouteList(requested);
  const totals = query.data?.pages[0]?.totales;
  /** Nulo: sin modo de selección. */
  const [selection, setSelection] = useState<Selection | null>(null);
  const [emptied, setEmptied] = useState("");
  const key = JSON.stringify(requested);
  const [seen, setSeen] = useState(key);
  if (seen !== key) {
    setSeen(key);
    if (selection?.ids.length) {
      setSelection(NOTHING);
      setEmptied("Al cambiar los filtros se ha vaciado la selección.");
    }
  }

  const routes = query.data?.pages.flatMap((page) => page.rutas) ?? [];
  const loaded = routes.map((route) => route.id);
  const chosen = selection ? present(selection.ids, loaded) : [];
  const choose = (next: Selection | null) => {
    setSelection(next);
    setEmptied("");
  };

  function content() {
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
        {selection ? (
          <SelectionBar
            selected={routes.filter((route) => chosen.includes(route.id))}
            limited={selection.limited}
            onAll={() => choose(selectAll(loaded))}
            onDone={(message) => {
              choose(NOTHING);
              if (message) setEmptied(message);
            }}
            onTrashed={(ids) => {
              choose(NOTHING);
              onTrashed(ids);
            }}
            onExit={() => choose(null)}
          />
        ) : (
          <button
            type="button"
            className={`${secondaryButton} mt-4`}
            onClick={() => choose(NOTHING)}
          >
            Seleccionar
          </button>
        )}
        <RouteList
          query={query}
          timeZone={timeZone}
          grouped
          layout={layout}
          picker={
            selection
              ? { ids: chosen, toggle: (id) => choose(toggle(chosen, id)) }
              : undefined
          }
        />
      </>
    );
  }

  return (
    <>
      <p role="status" className="sr-only">
        {totals && !query.isPlaceholderData ? routeCount(totals.rutas) : ""}
      </p>
      <p role="status" className={emptied ? "mt-3" : "sr-only"}>
        {emptied}
      </p>
      {content()}
    </>
  );
}

function History({ timeZone, preferred }: { timeZone: string; preferred: RouteView }) {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const tags = useTags();
  /** Lo que se acaba de enviar a la papelera, también desde el detalle. */
  const [trashed, setTrashed] = useState(
    () => (location.state as { trashed?: number[] } | null)?.trashed,
  );
  // Ya recogido: al recargar no vuelve a anunciarse.
  useEffect(() => {
    if (location.state) void navigate(location, { replace: true, state: null });
  }, [location, navigate]);

  const asked = readFilters(params);
  const filters = tags.data ? knownTags(asked, tags.data) : asked;
  const shown = historyView(params.get("vista"), preferred);
  const yearly = shown === "anual";
  const calendar = yearly || shown === "calendario";
  const change: Change = (changes) => setParams(withParams(params, changes), { replace: true });
  const view = (name: string) => `?${withParams(params, { vista: name })}`;
  // Hasta saber qué etiquetas existen no se sabe qué filtrar.
  const waiting = asked.tags.length > 0 && tags.isPending;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Rutas</h1>
        <nav aria-label="Organizar" className="flex gap-4">
          <Link to="/etiquetas" className="text-brand underline">
            Etiquetas
          </Link>
          <Link to="/papelera" className="text-brand underline">
            Papelera
          </Link>
        </nav>
        <nav aria-label="Vista" className="flex rounded-lg border border-line-strong p-0.5">
          <Link
            to={view("lista")}
            className={viewTab}
            aria-current={shown === "lista" ? "page" : undefined}
          >
            Lista
          </Link>
          <Link
            to={view("tarjetas")}
            className={viewTab}
            aria-current={shown === "tarjetas" ? "page" : undefined}
          >
            Tarjetas
          </Link>
          {/* Desde el año se queda en el año: al mes se pasa con el enlace «Mes». */}
          <Link
            to={view(yearly ? "anual" : "calendario")}
            className={viewTab}
            aria-current={calendar ? "page" : undefined}
          >
            Calendario
          </Link>
        </nav>
      </div>
      {trashed && <TrashNotice ids={trashed} onClose={() => setTrashed(undefined)} />}
      <FilterBar
        filters={filters}
        dates={!calendar}
        timeZone={timeZone}
        tags={tags.data ?? []}
        onChange={change}
      />
      {waiting ? (
        <Loading />
      ) : yearly ? (
        <YearView filters={commonFilters(filters)} />
      ) : calendar ? (
        <CalendarView filters={commonFilters(filters)} timeZone={timeZone} />
      ) : (
        <ListView
          layout={shown === "tarjetas" ? "tarjetas" : "lista"}
          filters={filters}
          timeZone={timeZone}
          onTrashed={setTrashed}
          onClear={() =>
            change({
              actividad: undefined,
              desde: undefined,
              hasta: undefined,
              texto: undefined,
              etiqueta: undefined,
            })
          }
        />
      )}
    </>
  );
}

export function TracksPage() {
  const { data: account } = useSession();
  return account ? (
    <History timeZone={account.zonaHoraria} preferred={account.vistaRutas} />
  ) : null;
}
