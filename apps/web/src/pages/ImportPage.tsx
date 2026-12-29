import { type ChangeEvent, useEffect, useState, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client.ts";
import { useSession } from "../auth/session.ts";
import { control, primaryButton, secondaryButton } from "../components/ui.tsx";
import {
  ImportQueue,
  isBusy,
  type Item,
  type ItemResult,
  MAX_FILES,
  progressText,
  type Upload,
} from "../import/queue.ts";
import { ACTIVITY_LABELS } from "../tracks/activities.ts";
import { formatDateTime, formatDistance, formatDuration } from "../tracks/format.ts";
import { useRefresh } from "../tracks/queries.ts";

const UPLOAD_TIMEOUT_MS = 5 * 60_000;

const PARAMS = { replace: "reemplazar", restore: "restaurar" };
const MAX_FILE_NAME_LENGTH = 255;

const upload: Upload = (file, target) => {
  const name = [...file.name].slice(0, MAX_FILE_NAME_LENGTH).join("");
  return api(`/importaciones${target ? `?${PARAMS[target.action]}=${target.route}` : ""}`, {
    method: "POST",
    body: file,
    timeoutMs: UPLOAD_TIMEOUT_MS,
    headers: { "X-Nombre-Archivo": encodeURIComponent(name) },
  });
};

const STATES = {
  importada: "Importada",
  reemplazada: "Reemplazada",
  repetida: "Repetida, omitida",
  papelera: "En la papelera",
  restaurada: "Restaurada",
  rechazada: "Rechazada",
};

/** El botón pulsado desaparece: el foco pasa a su resultado y no se pierde. */
const keepFocus = (button: HTMLElement) => button.closest("li")?.focus();

function Result({
  result,
  timeZone,
  onReplace,
  onRestore,
}: {
  result: ItemResult;
  timeZone: string;
  onReplace: () => void;
  onRestore: () => void;
}) {
  const { ruta, estado } = result;
  const saved = estado === "importada" || estado === "reemplazada" || estado === "restaurada";
  return (
    <li tabIndex={-1} className="rounded-lg border border-line p-3 wrap-anywhere">
      <p className="font-semibold">
        <span className={estado === "rechazada" ? "text-brand" : undefined}>{STATES[estado]}</span>
        {result.nombre && <span className="font-normal"> · {result.nombre}</span>}
      </p>
      {saved && ruta && (
        <dl className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {[
            ["Fecha", formatDateTime(ruta.inicio, timeZone)],
            ["Actividad", ACTIVITY_LABELS[ruta.actividad]],
            ["Distancia", formatDistance(ruta.distanciaMetros)],
            ["Tiempo activo", formatDuration(ruta.tiempoActivoSegundos)],
          ].map(([term, value]) => (
            <div key={term} className="flex gap-1">
              <dt className="text-muted">{term}:</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {estado !== "rechazada" && estado !== "papelera" && ruta && (
        <p className="mt-1 text-sm">
          <Link to={`/rutas/${ruta.id}`} className="text-brand underline">
            Ver la ruta
          </Link>
        </p>
      )}
      {result.motivo && <p className="mt-1 text-sm">{result.motivo.mensaje}</p>}
      {result.avisos.map((notice) => (
        <p key={notice.codigo} className="mt-1 text-sm text-muted">
          {notice.mensaje}
        </p>
      ))}
      {result.error && (
        <p role="alert" className="mt-1 text-sm font-semibold text-brand">
          {result.error}
        </p>
      )}
      {result.busy && (
        <p className="mt-1 text-sm">
          {result.busy === "replace" ? "Reemplazando…" : "Restaurando…"}
        </p>
      )}
      {(result.reemplazable || estado === "papelera") && !result.busy && (
        <button
          type="button"
          className={`${secondaryButton} mt-2`}
          onClick={(event) => {
            keepFocus(event.currentTarget);
            if (estado === "papelera") onRestore();
            else onReplace();
          }}
        >
          {estado === "papelera" ? "Restaurar" : "Reemplazar"}
        </button>
      )}
    </li>
  );
}

function FileItem({
  item,
  timeZone,
  queue,
}: {
  item: Item;
  timeZone: string;
  queue: ImportQueue;
}) {
  return (
    <li tabIndex={-1} className="rounded-xl border border-line bg-surface-raised p-4">
      <h2 className="font-semibold break-all">{item.name}</h2>
      {item.status === "pending" && <p className="text-sm text-muted">Pendiente</p>}
      {item.status === "uploading" && <p className="text-sm">Subiendo…</p>}
      {item.status === "rejected" && <p className="text-sm">Rechazado: {item.error}</p>}
      {item.status === "error" && (
        <div role="alert" className="flex flex-wrap items-center gap-3">
          <p className="text-sm font-semibold text-brand">{item.error}</p>
          <button
            type="button"
            className={primaryButton}
            onClick={(event) => {
              keepFocus(event.currentTarget);
              queue.retry(item.id);
            }}
          >
            Reintentar
          </button>
        </div>
      )}
      {item.results.length > 0 && (
        <ul className="mt-2 space-y-2">
          {item.results.map((result) => (
            <Result
              key={result.indice}
              result={result}
              timeZone={timeZone}
              onReplace={() => queue.replace(item.id, result.indice)}
              onRestore={() => queue.restore(item.id, result.indice)}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export function ImportPage() {
  const { data: account } = useSession();
  const [queue] = useState(() => new ImportQueue(upload));
  const items = useSyncExternalStore(queue.subscribe, queue.snapshot);
  const [tooMany, setTooMany] = useState(false);
  const busy = isBusy(items);
  const refresh = useRefresh();

  // Al salir de la página no se envían los pendientes.
  useEffect(() => {
    queue.start();
    return () => queue.stop();
  }, [queue]);

  // Las cifras de los accesorios y del historial cambian al importar.
  useEffect(() => {
    if (!busy && items.some((item) => item.results.length > 0)) void refresh();
  }, [busy, items, refresh]);

  useEffect(() => {
    if (!busy) return;
    const confirm = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", confirm);
    return () => window.removeEventListener("beforeunload", confirm);
  }, [busy]);

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])];
    // Para que volver a elegir los mismos archivos se note.
    event.target.value = "";
    if (files.length) setTooMany(!queue.add(files));
  }

  if (!account) return null;
  return (
    <>
      <h1 className="text-2xl font-bold">Importar</h1>
      <p id="importar-limites" className="mt-2 max-w-prose text-muted">
        Admite los JSON que exporta TolochaTracks y archivos GPX de cualquier programa: hasta{" "}
        {MAX_FILES} archivos cada vez, de 25 MB como máximo cada uno.
      </p>
      <div className="mt-4 max-w-md">
        <label htmlFor="archivos" className="mb-1 block font-semibold">
          Archivos JSON o GPX
        </label>
        <input
          id="archivos"
          type="file"
          multiple
          disabled={busy}
          onChange={choose}
          aria-describedby="importar-limites"
          className={`${control} disabled:opacity-50`}
        />
      </div>
      {tooMany && (
        <p role="alert" className="mt-4 rounded-lg border-2 border-brand p-3">
          Has elegido demasiados archivos: el máximo es de {MAX_FILES} cada vez. No se ha subido
          ninguno.
        </p>
      )}
      {busy && (
        <p className="mt-4 text-sm">
          No salgas de esta página hasta que termine: los archivos pendientes se detendrían.
        </p>
      )}
      <p role="status" className="mt-4 font-semibold">
        {progressText(items)}
      </p>
      <ul aria-label="Archivos" className="mt-2 space-y-3">
        {items.map((item) => (
          <FileItem key={item.id} item={item} timeZone={account.zonaHoraria} queue={queue} />
        ))}
      </ul>
    </>
  );
}
