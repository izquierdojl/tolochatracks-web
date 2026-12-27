// El año del calendario: doce meses pequeños con los días con rutas marcados.
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { addYears, isYear, monthGrid, monthName, monthToOpen } from "../../tracks/dates.ts";
import { withParams } from "../../tracks/filters.ts";
import { formatDistanceShort } from "../../tracks/format.ts";
import { type CalendarDay, useYearCalendar } from "../../tracks/queries.ts";
import { LoadError, Loading, secondaryButton } from "../ui.tsx";
import { CalendarTabs } from "./CalendarTabs.tsx";
import { TotalsSummary } from "./TotalsSummary.tsx";

function Month({
  month,
  days,
  onOpen,
}: {
  month: string;
  days: CalendarDay[];
  onOpen: () => void;
}) {
  const routes = days.reduce((sum, day) => sum + day.rutas, 0);
  const distance = days.reduce((sum, day) => sum + day.distanciaMetros, 0);
  const marked = new Set(days.map((day) => day.fecha));
  const name = monthName(month);
  return (
    <button
      type="button"
      aria-label={`${name}: ${routes === 1 ? "1 ruta" : `${routes} rutas`}, ${formatDistanceShort(distance)}`}
      onClick={onOpen}
      className="flex h-full w-full cursor-pointer flex-col rounded-lg border border-line-strong bg-surface-raised p-2 hover:border-brand"
    >
      <span aria-hidden="true" className="font-semibold">
        {name.split(" ")[0]}
      </span>
      <span aria-hidden="true" className="mt-1 grid w-full grid-cols-7 text-center text-xs">
        {monthGrid(month)
          .flat()
          .map((date, i) =>
            date && marked.has(date) ? (
              <span key={date} data-marked className="rounded bg-brand font-bold text-on-brand">
                {Number(date.slice(8))}
              </span>
            ) : (
              <span key={date ?? i} className="text-muted">
                {date && Number(date.slice(8))}
              </span>
            ),
          )}
      </span>
    </button>
  );
}

export function YearView({
  filters,
}: {
  /** Actividad, texto y etiquetas: las fechas no se aplican. */
  filters: Record<string, string | string[]>;
}) {
  const [params, setParams] = useSearchParams();
  const asked = params.get("anio");
  const year = asked !== null && isYear(asked) ? asked : undefined;
  const query = useYearCalendar({ ...filters, ...(year ? { anio: year } : {}) });
  const { data } = query;
  const current = year ?? data?.anio;

  const move = (count: number) => {
    if (current) {
      setParams(withParams(params, { anio: addYears(current, count) }), { replace: true });
    }
  };
  // Una entrada nueva en el historial, para que «atrás» vuelva al año.
  const open = (month: string) =>
    setParams(withParams(params, { vista: "calendario", mes: month, anio: undefined }));

  const dates = data && data.anio === current ? data.dias.map((day) => day.fecha) : [];

  return (
    <>
      <CalendarTabs
        current="anual"
        month={{
          vista: "calendario",
          anio: undefined,
          ...(current ? { mes: monthToOpen(params.get("mes"), current, dates) } : {}),
        }}
        year={{ vista: "anual" }}
      />
      <div className="mt-4 flex items-center justify-between gap-2">
        <button type="button" className={secondaryButton} onClick={() => move(-1)}>
          <ChevronLeft aria-hidden="true" className="size-5" />
          <span className="sr-only">Año anterior</span>
        </button>
        <h2 aria-live="polite" className="text-lg font-semibold">
          {current}
        </h2>
        <button type="button" className={secondaryButton} onClick={() => move(1)}>
          <ChevronRight aria-hidden="true" className="size-5" />
          <span className="sr-only">Año siguiente</span>
        </button>
      </div>
      {query.isPending && <Loading />}
      {query.isError && (
        <LoadError message={query.error.message} retry={() => void query.refetch()} />
      )}
      {data && (
        <>
          <TotalsSummary totals={data.totales} label="Totales del año" />
          <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 12 }, (_, i) => {
              const month = `${data.anio}-${String(i + 1).padStart(2, "0")}`;
              return (
                <li key={month}>
                  <Month
                    month={month}
                    days={data.dias.filter((day) => day.fecha.startsWith(`${month}-`))}
                    onOpen={() => open(month)}
                  />
                </li>
              );
            })}
          </ul>
          {data.dias.length === 0 && <p className="mt-3">No hay rutas en este año.</p>}
        </>
      )}
    </>
  );
}
