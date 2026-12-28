import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  apiActivityFilters,
  hasActivityFilters,
  readActivityFilters,
} from "../activity/filters.ts";
import { useActivity } from "../activity/queries.ts";
import { ORIGIN_LABELS, TYPE_LABELS } from "../activity/sentences.ts";
import { ACTIVITY_ORIGINS, ACTIVITY_TYPES } from "../activity/types.ts";
import { api } from "../api/client.ts";
import { useSession } from "../auth/session.ts";
import { ActivityEntryItem } from "../components/activity/ActivityEntry.tsx";
import { Dialog } from "../components/Dialog.tsx";
import {
  Field,
  FormError,
  LoadError,
  Loading,
  primaryButton,
  secondaryButton,
  SubmitButton,
} from "../components/ui.tsx";
import { withParams } from "../tracks/filters.ts";

function ClearDialog({
  onDone,
  onClose,
}: {
  onDone: () => void;
  onClose: () => void;
}) {
  const client = useQueryClient();
  const clear = useMutation({
    mutationFn: () => api("/registro", { method: "DELETE" }),
    onSuccess: async () => {
      await client.resetQueries({ queryKey: ["activity"] });
      onDone();
    },
  });
  return (
    <Dialog title="Vaciar registro" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!clear.isPending) clear.mutate();
        }}
      >
        <p>
          Se borrarán todas las entradas del registro, también las que ocultan los filtros. No se
          puede deshacer. Después quedará una entrada que indique que se ha vaciado.
        </p>
        <FormError error={clear.error} />
        <div className="flex flex-wrap gap-2">
          <SubmitButton pending={clear.isPending}>Vaciar registro</SubmitButton>
          <button type="button" className={secondaryButton} onClick={onClose}>
            Cancelar
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function FilterBar({
  params,
  setParams,
}: {
  params: URLSearchParams;
  setParams: ReturnType<typeof useSearchParams>[1];
}) {
  const filters = readActivityFilters(params);
  const change = (changes: Record<string, string | undefined>) =>
    setParams((previous) => withParams(previous, changes), { replace: true });
  return (
    <fieldset className="mt-4 flex flex-wrap items-end gap-3">
      <legend className="sr-only">Filtros</legend>
      <div className="w-full sm:w-48">
        <Field label="Tipo">
          {(props) => (
            <select
              {...props}
              value={filters.tipo ?? ""}
              onChange={(event) => change({ tipo: event.target.value || undefined })}
            >
              <option value="">Todos</option>
              {ACTIVITY_TYPES.map((tipo) => (
                <option key={tipo} value={tipo}>
                  {TYPE_LABELS[tipo]}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      <div className="w-full sm:w-48">
        <Field label="Origen">
          {(props) => (
            <select
              {...props}
              value={filters.origen ?? ""}
              onChange={(event) => change({ origen: event.target.value || undefined })}
            >
              <option value="">Todos</option>
              {ACTIVITY_ORIGINS.map((origen) => (
                <option key={origen} value={origen}>
                  {ORIGIN_LABELS[origen]}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      <div className="w-full sm:w-44">
        <Field label="Desde">
          {(props) => (
            <input
              {...props}
              type="date"
              value={filters.from ?? ""}
              onChange={(event) => change({ desde: event.target.value || undefined })}
            />
          )}
        </Field>
      </div>
      <div className="w-full sm:w-44">
        <Field
          label="Hasta"
          error={filters.inverted ? "No puede ser anterior a «Desde»" : undefined}
        >
          {(props) => (
            <input
              {...props}
              type="date"
              value={filters.to ?? ""}
              onChange={(event) => change({ hasta: event.target.value || undefined })}
            />
          )}
        </Field>
      </div>
      <label className="flex cursor-pointer items-center gap-2 py-2">
        <input
          type="checkbox"
          className="size-5 accent-brand"
          checked={filters.errors}
          onChange={(event) => change({ errores: event.target.checked ? "true" : undefined })}
        />
        Solo errores
      </label>
    </fieldset>
  );
}

function Activity({ timeZone }: { timeZone: string }) {
  const [params, setParams] = useSearchParams();
  const filters = readActivityFilters(params);
  const requested = apiActivityFilters(filters);
  const query = useActivity(requested);
  const [clearing, setClearing] = useState(false);
  const [message, setMessage] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);

  const entries = query.data?.pages.flatMap((page) => page.entradas) ?? [];
  const clearFilters = () =>
    setParams(
      (previous) =>
        withParams(previous, {
          tipo: undefined,
          origen: undefined,
          desde: undefined,
          hasta: undefined,
          errores: undefined,
        }),
      { replace: true },
    );

  function result() {
    if (query.isPending) return <Loading />;
    if (query.isError && !query.data) {
      return (
        <div className="mt-4">
          <LoadError message={query.error.message} retry={() => void query.refetch()} />
        </div>
      );
    }
    if (entries.length === 0) {
      return hasActivityFilters(filters) ? (
        <div className="mt-6 space-y-3">
          <p>Ninguna entrada cumple el filtro.</p>
          <button type="button" className={secondaryButton} onClick={clearFilters}>
            Quitar filtros
          </button>
        </div>
      ) : (
        <p className="mt-6">Todavía no hay actividad en tu cuenta.</p>
      );
    }
    return (
      <>
        <ul aria-label="Entradas del registro" className="mt-4 space-y-3">
          {entries.map((entry) => (
            <ActivityEntryItem key={entry.id} entry={entry} timeZone={timeZone} />
          ))}
        </ul>
        {query.isFetchNextPageError && (
          <p role="alert" className="mt-3">
            {query.error.message}
          </p>
        )}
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
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 ref={heading} tabIndex={-1} className="text-2xl font-bold">
          Registro
        </h1>
        <button type="button" className={primaryButton} onClick={() => setClearing(true)}>
          Vaciar registro
        </button>
      </div>
      <p role="status" className={message ? "mt-2" : "sr-only"}>
        {message}
      </p>
      <FilterBar params={params} setParams={setParams} />
      {result()}
      {clearing && (
        <ClearDialog
          onDone={() => {
            setClearing(false);
            setMessage("Registro vaciado.");
            setTimeout(() => heading.current?.focus());
          }}
          onClose={() => setClearing(false)}
        />
      )}
    </>
  );
}

export function ActivityPage() {
  const { data: account } = useSession();
  return account ? <Activity timeZone={account.zonaHoraria} /> : null;
}
