import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { ACTIVITY_LABELS } from "../../tracks/activities.ts";
import {
  formatDateTime,
  formatDistanceShort,
  formatDuration,
  formatMonthGroup,
  formatSpeed,
} from "../../tracks/format.ts";
import type { ListedRoute, useRouteList } from "../../tracks/queries.ts";
import { secondaryButton } from "../ui.tsx";
import { TagList } from "./TagList.tsx";
import { Thumbnail } from "./Thumbnail.tsx";

/** Para elegir rutas: con ella, las tarjetas dejan de ser enlaces. */
export interface Picker {
  ids: number[];
  toggle: (id: number) => void;
}

const card = "flex items-center gap-3 rounded-xl border border-line bg-surface-raised p-3";

function Summary({ route, timeZone }: { route: ListedRoute; timeZone: string }) {
  return (
    <>
      <Thumbnail shape={route.miniatura} activity={route.actividad} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">
          {route.nombre ?? ACTIVITY_LABELS[route.actividad]}
        </span>
        <span className="block text-sm text-muted">
          {formatDateTime(route.inicio, timeZone)}
        </span>
        <span className="flex flex-wrap gap-x-4 text-sm">
          <span>
            <span className="sr-only">Distancia: </span>
            {formatDistanceShort(route.distanciaMetros)}
          </span>
          <span>
            <span className="sr-only">Tiempo activo: </span>
            {formatDuration(route.tiempoActivoSegundos)}
          </span>
          <span>
            <span className="sr-only">Velocidad media: </span>
            {formatSpeed(route.velocidadMediaTotal)}
          </span>
        </span>
        <TagList names={route.etiquetas.map((tag) => tag.nombre)} />
      </span>
    </>
  );
}

function Card({
  route,
  timeZone,
  picker,
}: {
  route: ListedRoute;
  timeZone: string;
  picker: Picker | undefined;
}) {
  const content = <Summary route={route} timeZone={timeZone} />;
  return (
    <li>
      {picker ? (
        // La etiqueta entera es la ruta, así que la casilla se identifica con ella.
        <label className={`${card} cursor-pointer`}>
          <input
            type="checkbox"
            className="size-5 shrink-0 accent-brand"
            checked={picker.ids.includes(route.id)}
            onChange={() => picker.toggle(route.id)}
          />
          {content}
        </label>
      ) : (
        <Link to={`/rutas/${route.id}`} className={card}>
          {content}
        </Link>
      )}
    </li>
  );
}

function groups(routes: ListedRoute[], timeZone: string) {
  const list: { month: string; routes: ListedRoute[] }[] = [];
  for (const route of routes) {
    const month = formatMonthGroup(route.inicio, timeZone);
    if (list[list.length - 1]?.month !== month) list.push({ month, routes: [] });
    list[list.length - 1]!.routes.push(route);
  }
  return list;
}

/** Las páginas cargadas de un listado, con «Cargar más». */
export function RouteList({
  query,
  timeZone,
  grouped = false,
  picker,
}: {
  query: ReturnType<typeof useRouteList>;
  timeZone: string;
  grouped?: boolean;
  picker?: Picker | undefined;
}) {
  const routes = query.data?.pages.flatMap((page) => page.rutas) ?? [];
  const container = useRef<HTMLDivElement>(null);
  /** Cuántas había al pedir más. */
  const pending = useRef<number | null>(null);

  // Con la última página desaparece el botón: el foco pasa a la primera ruta nueva.
  useEffect(() => {
    const before = pending.current;
    if (before === null || routes.length <= before) return;
    pending.current = null;
    if (!query.hasNextPage) container.current?.querySelectorAll("a")[before]?.focus();
  }, [routes.length, query.hasNextPage]);

  const list = (shown: ListedRoute[]) => (
    <ul className="space-y-2">
      {shown.map((route) => (
        <Card key={route.id} route={route} timeZone={timeZone} picker={picker} />
      ))}
    </ul>
  );

  return (
    <div ref={container} className="mt-4">
      {grouped
        ? groups(routes, timeZone).map(({ month, routes: shown }) => (
            <section key={month} className="mt-4">
              <h2 className="mb-2 font-semibold text-muted">{month}</h2>
              {list(shown)}
            </section>
          ))
        : list(routes)}
      {query.isFetchNextPageError && (
        <p role="alert" className="mt-3">
          {query.error.message}
        </p>
      )}
      {query.hasNextPage && (
        <button
          type="button"
          className={`${secondaryButton} mt-4`}
          aria-disabled={query.isFetchingNextPage || query.isPlaceholderData}
          onClick={() => {
            if (query.isFetchingNextPage || query.isPlaceholderData) return;
            pending.current = routes.length;
            void query.fetchNextPage();
          }}
        >
          {query.isFetchingNextPage ? "Cargando…" : "Cargar más"}
        </button>
      )}
    </div>
  );
}
