import { TrendingUp } from "lucide-react";
import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { ACTIVITY_ICONS, ACTIVITY_LABELS } from "../../tracks/activities.ts";
import {
  formatDateTime,
  formatDistanceShort,
  formatDuration,
  formatElevation,
  formatMonthGroup,
  formatSpeed,
} from "../../tracks/format.ts";
import type { ListedRoute, useRouteList } from "../../tracks/queries.ts";
import { RouteAccessoryTags } from "../accessories/RouteAccessories.tsx";
import { secondaryButton } from "../ui.tsx";
import { TagList } from "./TagList.tsx";
import { Thumbnail } from "./Thumbnail.tsx";

/** Cómo se dibujan las rutas. */
export type RouteLayout = "lista" | "tarjetas";

/** Para elegir rutas: con ella, dejan de ser enlaces. */
export interface Picker {
  ids: number[];
  toggle: (id: number) => void;
}

const box = "rounded-xl border border-line bg-surface-raised p-3";
const row = `flex items-center gap-3 ${box}`;
const tile = `relative flex h-full flex-col gap-2 ${box}`;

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
        <RouteAccessoryTags items={route.accesorios} />
      </span>
    </>
  );
}

/** El trazado en grande y las cifras debajo. */
function Tile({ route, timeZone }: { route: ListedRoute; timeZone: string }) {
  const Icon = ACTIVITY_ICONS[route.actividad];
  return (
    <>
      <Thumbnail shape={route.miniatura} activity={route.actividad} large />
      <span className="block min-w-0">
        <span className="line-clamp-2 font-semibold wrap-anywhere">
          {route.nombre ?? ACTIVITY_LABELS[route.actividad]}
        </span>
        <span className="block text-sm text-muted">{formatDateTime(route.inicio, timeZone)}</span>
        <span className="flex items-center gap-1 text-sm text-muted">
          <Icon aria-hidden="true" className="size-4" />
          <span className="sr-only">Actividad: </span>
          {ACTIVITY_LABELS[route.actividad]}
        </span>
        <span className="mt-1 flex flex-wrap gap-x-4">
          <span>
            <span className="sr-only">Distancia: </span>
            {formatDistanceShort(route.distanciaMetros)}
          </span>
          <span>
            <span className="sr-only">Tiempo activo: </span>
            {formatDuration(route.tiempoActivoSegundos)}
          </span>
          <span className="flex items-center gap-1">
            <TrendingUp aria-hidden="true" className="size-4" />
            <span className="sr-only">Desnivel positivo: </span>
            {formatElevation(route.desnivelPositivoMetros)}
          </span>
        </span>
        <TagList names={route.etiquetas.map((tag) => tag.nombre)} />
        <RouteAccessoryTags items={route.accesorios} />
      </span>
    </>
  );
}

function Card({
  layout,
  route,
  timeZone,
  picker,
}: {
  layout: RouteLayout;
  route: ListedRoute;
  timeZone: string;
  picker: Picker | undefined;
}) {
  const tiled = layout === "tarjetas";
  const Content = tiled ? Tile : Summary;
  const content = <Content route={route} timeZone={timeZone} />;
  const card = tiled ? tile : row;
  return (
    <li className="min-w-0">
      {picker ? (
        // La etiqueta entera es la ruta, así que la casilla se identifica con ella.
        <label className={`${card} cursor-pointer`}>
          <input
            type="checkbox"
            // En las tarjetas, sobre una esquina del trazado.
            className={`size-5 shrink-0 accent-brand ${tiled ? "absolute top-5 left-5" : ""}`}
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
  layout = "lista",
  picker,
}: {
  query: ReturnType<typeof useRouteList>;
  timeZone: string;
  grouped?: boolean;
  layout?: RouteLayout;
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
    <ul
      className={layout === "tarjetas" ? "grid gap-3 sm:grid-cols-2 lg:grid-cols-3" : "space-y-2"}
    >
      {shown.map((route) => (
        <Card
          key={route.id}
          layout={layout}
          route={route}
          timeZone={timeZone}
          picker={picker}
        />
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
