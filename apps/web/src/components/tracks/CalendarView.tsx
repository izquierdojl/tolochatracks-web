import { ChevronLeft, ChevronRight } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { ACTIVITY_ICONS, ACTIVITY_LABELS } from "../../tracks/activities.ts";
import { addMonths, isDate, isMonth, longDate, monthGrid, monthName } from "../../tracks/dates.ts";
import { withParams } from "../../tracks/filters.ts";
import { formatDistanceShort, formatKilometers } from "../../tracks/format.ts";
import { type CalendarDay, useCalendar, useRouteList } from "../../tracks/queries.ts";
import { LoadError, Loading, secondaryButton } from "../ui.tsx";
import { CalendarTabs } from "./CalendarTabs.tsx";
import { RouteList } from "./RouteList.tsx";
import { TotalsSummary } from "./TotalsSummary.tsx";

const WEEKDAYS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
const SHORT = ["L", "M", "X", "J", "V", "S", "D"];

const and = new Intl.ListFormat("es", { type: "conjunction" });

/** Lo que anuncia un lector de pantalla en un día con rutas. */
function describe(day: CalendarDay) {
  const routes = day.rutas === 1 ? "1 ruta" : `${day.rutas} rutas`;
  const activities = and.format(day.actividades.map((activity) => ACTIVITY_LABELS[activity]));
  const distance = formatDistanceShort(day.distanciaMetros);
  return `${longDate(day.fecha)}: ${routes}, ${activities}, ${distance}`;
}

function DayButton({
  day,
  selected,
  onSelect,
}: {
  day: CalendarDay;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={describe(day)}
      aria-pressed={selected}
      onClick={onSelect}
      className="flex h-full min-h-16 w-full cursor-pointer flex-col items-center gap-0.5 rounded-lg border-2 border-line-strong bg-surface-raised p-0.5 aria-pressed:border-brand aria-pressed:bg-brand aria-pressed:text-on-brand"
    >
      <span className="font-semibold">{Number(day.fecha.slice(8))}</span>
      <span aria-hidden="true" className="flex flex-wrap justify-center gap-0.5">
        {day.actividades.map((activity) => {
          const Icon = ACTIVITY_ICONS[activity];
          return <Icon key={activity} className="size-3.5" />;
        })}
      </span>
      <span aria-hidden="true" className="text-xs">
        <span className="sm:hidden">{formatKilometers(day.distanciaMetros)}</span>
        <span className="hidden sm:inline">{formatDistanceShort(day.distanciaMetros)}</span>
      </span>
    </button>
  );
}

function DayRoutes({
  day,
  filters,
  timeZone,
}: {
  day: string;
  filters: Record<string, string | string[]>;
  timeZone: string;
}) {
  const query = useRouteList({ ...filters, desde: day, hasta: day });
  return (
    <section aria-label={`Rutas del ${longDate(day)}`} className="mt-6">
      <h2 className="font-semibold">{longDate(day)}</h2>
      {query.isPending && <Loading />}
      {query.isError && !query.data && (
        <LoadError message={query.error.message} retry={() => void query.refetch()} />
      )}
      <RouteList query={query} timeZone={timeZone} />
    </section>
  );
}

export function CalendarView({
  filters,
  timeZone,
}: {
  /** Actividad, texto y etiquetas: las fechas no se aplican. */
  filters: Record<string, string | string[]>;
  timeZone: string;
}) {
  const [params, setParams] = useSearchParams();
  const asked = params.get("mes");
  const month = asked !== null && isMonth(asked) ? asked : undefined;
  const query = useCalendar({ ...filters, ...(month ? { mes: month } : {}) });
  const { data } = query;
  const current = month ?? data?.mes;

  const picked = params.get("dia");
  const selected =
    picked !== null && isDate(picked) && picked.startsWith(`${current}-`) ? picked : undefined;

  const change = (changes: Record<string, string | undefined>) =>
    setParams(withParams(params, changes), { replace: true });
  const move = (count: number) => {
    if (current) change({ mes: addMonths(current, count), dia: undefined });
  };

  return (
    <>
      <CalendarTabs
        current="mes"
        month={{ vista: "calendario" }}
        year={{ vista: "anual", anio: current?.slice(0, 4), dia: undefined }}
      />
      <div className="mt-4 flex items-center justify-between gap-2">
        <button type="button" className={secondaryButton} onClick={() => move(-1)}>
          <ChevronLeft aria-hidden="true" className="size-5" />
          <span className="sr-only">Mes anterior</span>
        </button>
        <h2 aria-live="polite" className="text-lg font-semibold">
          {current && monthName(current)}
        </h2>
        <button type="button" className={secondaryButton} onClick={() => move(1)}>
          <ChevronRight aria-hidden="true" className="size-5" />
          <span className="sr-only">Mes siguiente</span>
        </button>
      </div>
      {query.isPending && <Loading />}
      {query.isError && (
        <LoadError message={query.error.message} retry={() => void query.refetch()} />
      )}
      {data && (
        <>
          <TotalsSummary totals={data.totales} label="Totales del mes" />
          <table className="mt-4 w-full table-fixed border-separate border-spacing-0.5">
            <caption className="sr-only">{monthName(data.mes)}</caption>
            <thead>
              <tr>
                {WEEKDAYS.map((name, i) => (
                  <th key={name} scope="col" className="text-sm text-muted">
                    <span aria-hidden="true">{SHORT[i]}</span>
                    <span className="sr-only">{name}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {monthGrid(data.mes).map((week, i) => (
                <tr key={i} className="h-16">
                  {week.map((date, column) => {
                    const day = data.dias.find((d) => d.fecha === date);
                    return (
                      <td key={date ?? column} className="p-0 text-center align-top">
                        {day ? (
                          <DayButton
                            day={day}
                            selected={day.fecha === selected}
                            onSelect={() => change({ mes: data.mes, dia: day.fecha })}
                          />
                        ) : (
                          date && <span className="text-muted">{Number(date.slice(8))}</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          {data.dias.length > 0 && (
            <p className="mt-1 text-xs text-muted sm:hidden">Distancias en kilómetros.</p>
          )}
          {data.dias.length === 0 && <p className="mt-3">No hay rutas en este mes.</p>}
        </>
      )}
      {selected && (
        <DayRoutes key={selected} day={selected} filters={filters} timeZone={timeZone} />
      )}
    </>
  );
}
