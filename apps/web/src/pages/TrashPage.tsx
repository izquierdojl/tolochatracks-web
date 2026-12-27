import { useMutation } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client.ts";
import { useSession } from "../auth/session.ts";
import { Dialog } from "../components/Dialog.tsx";
import {
  FormError,
  LoadError,
  Loading,
  secondaryButton,
  SubmitButton,
} from "../components/ui.tsx";
import { ACTIVITY_LABELS } from "../tracks/activities.ts";
import { formatDateTime, formatDistanceShort, formatDuration } from "../tracks/format.ts";
import { type TrashedRoute, useRefresh, useTrash } from "../tracks/queries.ts";
import {
  MAX_SELECTION,
  present,
  routeCount,
  selectAll,
  type Selection,
  toggle,
} from "../tracks/selection.ts";
import { daysLeft } from "../tracks/trash.ts";

/** Una ruta o, sin ella, toda la papelera. */
type Doomed = { route?: TrashedRoute };

function DestroyDialog({
  doomed,
  total,
  gpx,
  onDone,
  onClose,
}: {
  doomed: Doomed;
  total: number;
  /** Alguna puede compartir su archivo original con otra. */
  gpx: boolean;
  onDone: (message: string) => void;
  onClose: () => void;
}) {
  const refresh = useRefresh();
  const count = doomed.route ? 1 : total;
  const destroy = useMutation({
    mutationFn: () =>
      api(doomed.route ? `/papelera/${doomed.route.id}` : "/papelera", { method: "DELETE" }),
    onSuccess: async () => {
      await refresh();
      onDone(count === 1 ? "Ruta eliminada definitivamente." : "Papelera vaciada.");
    },
  });

  return (
    <Dialog
      title={doomed.route ? "Eliminar definitivamente" : "Vaciar papelera"}
      onClose={onClose}
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!destroy.isPending) destroy.mutate();
        }}
      >
        <p>
          {count === 1 ? "Se borrará" : "Se borrarán"} {routeCount(count)} definitivamente. No se
          puede deshacer.
        </p>
        {gpx && (
          <p className="text-sm">
            El archivo original de un GPX se conserva, con el recorrido, mientras lo use otra ruta.
          </p>
        )}
        <FormError error={destroy.error} />
        <div className="flex flex-wrap gap-2">
          <SubmitButton pending={destroy.isPending}>
            {doomed.route ? "Eliminar" : "Vaciar"}
          </SubmitButton>
          <button type="button" className={secondaryButton} onClick={onClose}>
            Cancelar
          </button>
        </div>
      </form>
    </Dialog>
  );
}

const NOTHING: Selection = { ids: [], limited: false };

function Trash({ timeZone }: { timeZone: string }) {
  const query = useTrash();
  const refresh = useRefresh();
  const [selection, setSelection] = useState(NOTHING);
  const [doomed, setDoomed] = useState<Doomed | null>(null);
  const [message, setMessage] = useState("");
  const [now] = useState(() => Date.now());
  const heading = useRef<HTMLHeadingElement>(null);

  const routes = query.data?.pages.flatMap((page) => page.rutas) ?? [];
  const total = query.data?.pages[0]?.total ?? 0;
  const loaded = routes.map((route) => route.id);
  const chosen = present(selection.ids, loaded);

  /** Las filas desaparecen con sus botones: el foco pasa al título. */
  const done = (text: string) => {
    setDoomed(null);
    setSelection(NOTHING);
    setMessage(text);
    setTimeout(() => heading.current?.focus());
  };

  const restore = useMutation({
    mutationFn: (ids: number[]) =>
      api("/papelera/restaurar", { method: "POST", body: { rutas: ids } }),
    onMutate: () => setMessage(""),
    onSuccess: async (_, ids) => {
      await refresh();
      done(ids.length === 1 ? "Ruta restaurada." : `${routeCount(ids.length)} restauradas.`);
    },
  });
  const bring = (ids: number[]) => {
    if (ids.length && !restore.isPending) restore.mutate(ids);
  };

  const needsWarning = doomed?.route
    ? doomed.route.origen === "gpx"
    : query.hasNextPage || routes.some((route) => route.origen === "gpx");

  return (
    <>
      <p>
        <Link to="/rutas" className="text-brand underline">
          Volver al historial
        </Link>
      </p>
      <h1 ref={heading} tabIndex={-1} className="mt-2 text-2xl font-bold">
        Papelera
      </h1>
      <p className="mt-2 max-w-prose text-muted">
        Las rutas borradas se eliminan definitivamente a los 30 días.
      </p>
      <p role="status" className="mt-2">
        {message}
      </p>
      {query.isPending && <Loading />}
      {query.isError && !query.data && (
        <LoadError message={query.error.message} retry={() => void query.refetch()} />
      )}
      {query.data && routes.length === 0 && <p className="mt-4">La papelera está vacía.</p>}
      {routes.length > 0 && (
        <>
          <div role="group" aria-label="Acciones" className="mt-2 space-y-2">
            <p role="status" className="font-semibold">
              {routeCount(total)} en la papelera
              {chosen.length > 0 && `, ${chosen.length} ${chosen.length === 1 ? "seleccionada" : "seleccionadas"}`}
              {selection.limited && `. El máximo es de ${MAX_SELECTION} rutas a la vez`}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={secondaryButton}
                onClick={() => setSelection(selectAll(loaded))}
              >
                Seleccionar todas
              </button>
              <button
                type="button"
                className={`${secondaryButton} aria-disabled:cursor-not-allowed aria-disabled:opacity-50`}
                aria-disabled={!chosen.length || restore.isPending}
                onClick={() => bring(chosen)}
              >
                Restaurar
              </button>
              <button type="button" className={secondaryButton} onClick={() => setDoomed({})}>
                Vaciar papelera
              </button>
            </div>
          </div>
          {restore.isError && (
            <p role="alert" className="mt-2">
              {restore.error.message}
            </p>
          )}
          <ul aria-label="Rutas borradas" className="mt-3 space-y-2">
            {routes.map((route) => {
              const name = route.nombre ?? ACTIVITY_LABELS[route.actividad];
              const date = formatDateTime(route.inicio, timeZone);
              const spoken = <span className="sr-only">{` ${name}, ${date}`}</span>;
              return (
                <li key={route.id} className="rounded-xl border border-line bg-surface-raised p-3">
                  <label className="flex cursor-pointer items-start gap-3">
                    <input
                      type="checkbox"
                      className="mt-1 size-5 shrink-0 accent-brand"
                      checked={chosen.includes(route.id)}
                      onChange={() => setSelection(toggle(chosen, route.id))}
                    />
                    <span className="min-w-0">
                      <span className="block font-semibold wrap-anywhere">{name}</span>
                      <span className="block text-sm text-muted">{date}</span>
                      <span className="block text-sm">
                        {formatDistanceShort(route.distanciaMetros)} ·{" "}
                        {formatDuration(route.tiempoActivoSegundos)} ·{" "}
                        {daysLeft(route.caducaEn, now)}
                      </span>
                    </span>
                  </label>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      className={secondaryButton}
                      onClick={() => bring([route.id])}
                    >
                      Restaurar{spoken}
                    </button>
                    <button
                      type="button"
                      className={secondaryButton}
                      onClick={() => setDoomed({ route })}
                    >
                      Eliminar definitivamente{spoken}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          {query.isFetchNextPageError && <p role="alert">{query.error.message}</p>}
          {query.hasNextPage && (
            <button
              type="button"
              className={`${secondaryButton} mt-4`}
              aria-disabled={query.isFetchingNextPage}
              onClick={() => {
                if (!query.isFetchingNextPage) void query.fetchNextPage();
              }}
            >
              {query.isFetchingNextPage ? "Cargando…" : "Cargar más"}
            </button>
          )}
        </>
      )}
      {doomed && (
        <DestroyDialog
          doomed={doomed}
          total={total}
          gpx={needsWarning}
          onDone={done}
          onClose={() => setDoomed(null)}
        />
      )}
    </>
  );
}

export function TrashPage() {
  const { data: account } = useSession();
  return account ? <Trash timeZone={account.zonaHoraria} /> : null;
}
