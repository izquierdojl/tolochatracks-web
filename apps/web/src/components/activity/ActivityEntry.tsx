import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { shortBrowser } from "../../activity/browser.ts";
import { useEntryRoutes } from "../../activity/queries.ts";
import {
  changeText,
  fieldLabel,
  formatChangeValue,
  ORIGIN_LABELS,
  REJECTION_LABELS,
  RESULT_LABELS,
  routeTitle,
  sentence,
} from "../../activity/sentences.ts";
import type {
  ActivityChange,
  ActivityEntry,
  ActivityRoute,
} from "../../activity/types.ts";
import { ACTIVITY_LABELS } from "../../tracks/activities.ts";
import { formatDateTime } from "../../tracks/format.ts";
import { LoadError, Loading, secondaryButton } from "../ui.tsx";

function objectOf(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function EntryData({ entry }: { entry: ActivityEntry }) {
  const datos = objectOf(entry.datos);
  if (!datos) return null;
  const motivo = objectOf(datos.motivo);
  const cambios = Array.isArray(datos.cambios) ? (datos.cambios as ActivityChange[]) : [];
  const anadidas = Array.isArray(datos.anadidas) ? (datos.anadidas as string[]) : undefined;
  const quitadas = Array.isArray(datos.quitadas) ? (datos.quitadas as string[]) : undefined;
  const anadidos = Array.isArray(datos.anadidos) ? (datos.anadidos as string[]) : undefined;
  const quitados = Array.isArray(datos.quitados) ? (datos.quitados as string[]) : undefined;
  const sustituidos = Array.isArray(datos.sustituidos)
    ? (datos.sustituidos as string[])
    : undefined;
  return (
    <div className="mt-2 space-y-1 text-sm wrap-anywhere">
      {"formato" in datos && (
        <p>
          Formato:{" "}
          {datos.formato === "json" ? "JSON" : datos.formato === "gpx" ? "GPX" : "desconocido"}
        </p>
      )}
      {motivo && typeof motivo.mensaje === "string" && <p>Error: {motivo.mensaje}</p>}
      {typeof datos.motivo === "string" && (
        <p>{REJECTION_LABELS[datos.motivo] ?? datos.motivo}</p>
      )}
      {datos.espera === true && <p>Empieza la espera por demasiados intentos.</p>}
      {typeof datos.modelo === "string" && <p>Modelo: {datos.modelo}</p>}
      {typeof datos.fecha === "string" && (
        <p>Fecha de retirada: {formatChangeValue("fecha", datos.fecha)}</p>
      )}
      {cambios.map((change, index) => (
        <p key={`${change.campo}-${index}`}>{changeText(change)}</p>
      ))}
      {anadidas && <p>Añadidas: {formatChangeValue("etiquetas", anadidas)}</p>}
      {quitadas && <p>Quitadas: {formatChangeValue("etiquetas", quitadas)}</p>}
      {anadidos && <p>Accesorios añadidos: {formatChangeValue("accesorios", anadidos)}</p>}
      {quitados && <p>Accesorios quitados: {formatChangeValue("accesorios", quitados)}</p>}
      {sustituidos && sustituidos.length > 0 && (
        <p>Dejan de ser por defecto: {formatChangeValue("accesorios", sustituidos)}</p>
      )}
      {typeof datos.antes === "string" && typeof datos.rutas === "number" && (
        <p>
          {fieldLabel("etiquetas")}: «{datos.antes}»{typeof datos.despues === "string"
            ? ` → «${datos.despues}»`
            : ""}{" "}
          · {datos.rutas} {datos.rutas === 1 ? "ruta" : "rutas"}
        </p>
      )}
      {typeof datos.antes === "string" && typeof datos.accesorios === "number" && (
        <p>
          Tipo: «{datos.antes}»{typeof datos.despues === "string"
            ? ` → «${datos.despues}»`
            : ""}{" "}
          · {datos.accesorios} {datos.accesorios === 1 ? "accesorio" : "accesorios"}
        </p>
      )}
      {typeof datos.modelo === "string" && typeof datos.rutas === "number" && (
        <p>
          Afecta a {datos.rutas} {datos.rutas === 1 ? "ruta" : "rutas"}.
        </p>
      )}
    </div>
  );
}

function RouteTitle({ route }: { route: ActivityRoute }) {
  const title = routeTitle(route);
  return route.visible && route.id !== null ? (
    <Link to={`/rutas/${route.id}`} className="text-brand underline wrap-anywhere">
      {title}
    </Link>
  ) : (
    <span className="wrap-anywhere">{title}</span>
  );
}

function RouteItem({ route, timeZone }: { route: ActivityRoute; timeZone: string }) {
  return (
    <li className="rounded-lg border border-line p-3 wrap-anywhere">
      <p className="font-semibold">
        <RouteTitle route={route} />
        {route.resultado && (
          <span className="ml-2 font-normal">
            {RESULT_LABELS[route.resultado] ?? route.resultado}
          </span>
        )}
      </p>
      {(route.inicio || route.actividad) && (
        <p className="text-sm text-muted">
          {[
            route.inicio ? formatDateTime(route.inicio, timeZone) : null,
            route.actividad ? ACTIVITY_LABELS[route.actividad] : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}
      {route.cambios.map((change, index) => (
        <p key={`${change.campo}-${index}`} className="text-sm">
          {changeText(change)}
        </p>
      ))}
      {route.motivo && <p className="text-sm">{route.motivo.mensaje}</p>}
      {route.avisos.map((notice) => (
        <p key={notice.codigo} className="text-sm text-muted">
          {notice.mensaje}
        </p>
      ))}
    </li>
  );
}

function EntryRoutes({ entry, timeZone }: { entry: ActivityEntry; timeZone: string }) {
  const query = useEntryRoutes(entry.id, entry.numeroRutas > 0);
  if (entry.numeroRutas === 0) return null;
  if (query.isPending) return <Loading />;
  if (query.isError && !query.data) {
    return <LoadError message={query.error.message} retry={() => void query.refetch()} />;
  }
  const routes = query.data?.pages.flatMap((page) => page.rutas) ?? [];
  return (
    <div className="mt-3">
      <ul aria-label="Rutas de la entrada" className="space-y-2">
        {routes.map((route, index) => (
          <RouteItem key={`${route.id ?? "ruta"}-${index}`} route={route} timeZone={timeZone} />
        ))}
      </ul>
      {query.isFetchNextPageError && <p role="alert">{query.error.message}</p>}
      {query.hasNextPage && (
        <button
          type="button"
          className={`${secondaryButton} mt-3`}
          aria-disabled={query.isFetchingNextPage}
          onClick={() => {
            if (!query.isFetchingNextPage) void query.fetchNextPage();
          }}
        >
          {query.isFetchingNextPage ? "Cargando…" : "Cargar más"}
        </button>
      )}
    </div>
  );
}

export function ActivityEntryItem({
  entry,
  timeZone,
}: {
  entry: ActivityEntry;
  timeZone: string;
}) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  const browser = entry.navegador ? shortBrowser(entry.navegador) : null;
  return (
    <li className="rounded-xl border border-line bg-surface-raised p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 basis-60">
          <p className="text-sm text-muted">
            {formatDateTime(entry.fecha, timeZone)} · {ORIGIN_LABELS[entry.origen]}
          </p>
          <p className="font-semibold wrap-anywhere">
            {sentence(entry)}
            {entry.error && <span className="ml-2 text-brand">Error</span>}
          </p>
          {entry.archivo && <p className="text-sm wrap-anywhere">Archivo: {entry.archivo}</p>}
          {entry.ruta && (
            <p className="mt-1 flex flex-wrap gap-x-2 gap-y-1 text-sm">
              {entry.ruta.resultado && (
                <span>{RESULT_LABELS[entry.ruta.resultado] ?? entry.ruta.resultado}</span>
              )}
              <RouteTitle route={entry.ruta} />
              {entry.ruta.inicio && (
                <span className="text-muted">{formatDateTime(entry.ruta.inicio, timeZone)}</span>
              )}
            </p>
          )}
          {entry.numeroRutas > 1 && (
            <p className="mt-1 text-sm">{entry.numeroRutas} rutas</p>
          )}
          {(entry.ip || browser) && (
            <p className="mt-1 text-sm text-muted wrap-anywhere">
              {[
                entry.ip ? `IP: ${entry.ip}` : null,
                browser ? `Navegador: ${browser}` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          )}
        </div>
        <button
          type="button"
          className={secondaryButton}
          aria-expanded={open}
          aria-controls={panel}
          onClick={() => setOpen(!open)}
        >
          {open ? "Ocultar detalle" : "Ver detalle"}
        </button>
      </div>
      <div id={panel} hidden={!open} className="mt-3 border-t border-line pt-3">
        {open && (
          <>
            <dl className="grid gap-1 text-sm">
              <div>
                <dt className="inline text-muted">Fecha: </dt>
                <dd className="inline">{formatDateTime(entry.fecha, timeZone)}</dd>
              </div>
              <div>
                <dt className="inline text-muted">Origen: </dt>
                <dd className="inline">{ORIGIN_LABELS[entry.origen]}</dd>
              </div>
              {entry.ip && (
                <div>
                  <dt className="inline text-muted">IP: </dt>
                  <dd className="inline wrap-anywhere">{entry.ip}</dd>
                </div>
              )}
              {entry.navegador && (
                <div>
                  <dt className="inline text-muted">Navegador: </dt>
                  <dd className="inline wrap-anywhere">{entry.navegador}</dd>
                </div>
              )}
              {entry.archivo && (
                <div>
                  <dt className="inline text-muted">Archivo: </dt>
                  <dd className="inline wrap-anywhere">{entry.archivo}</dd>
                </div>
              )}
            </dl>
            <EntryData entry={entry} />
            <EntryRoutes entry={entry} timeZone={timeZone} />
          </>
        )}
      </div>
    </li>
  );
}
