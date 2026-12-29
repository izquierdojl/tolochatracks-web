import { useMutation } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import { useAccessories } from "../../accessories/queries.ts";
import { api, fieldErrors } from "../../api/client.ts";
import { type ListedRoute, useRefresh, useTags } from "../../tracks/queries.ts";
import { MAX_SELECTION, routeCount } from "../../tracks/selection.ts";
import { addTags } from "../../tracks/tagNames.ts";
import { Dialog } from "../Dialog.tsx";
import { FormError, Loading, secondaryButton, SubmitButton } from "../ui.tsx";
import { TagPicker } from "./TagPicker.tsx";

function TagDialog({
  routes,
  onDone,
  onClose,
}: {
  routes: ListedRoute[];
  onDone: () => void;
  onClose: () => void;
}) {
  const tags = useTags();
  const refresh = useRefresh();
  const [chosen, setChosen] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [removed, setRemoved] = useState<number[]>([]);
  const [empty, setEmpty] = useState(false);
  const suggestions = tags.data?.map((tag) => tag.nombre) ?? [];
  const present = new Map(routes.flatMap((r) => r.etiquetas).map((tag) => [tag.id, tag.nombre]));

  const apply = useMutation({
    mutationFn: (body: object) => api("/rutas/etiquetas", { method: "POST", body }),
    onSuccess: async () => {
      await refresh();
      onDone();
    },
  });
  const errors = fieldErrors(apply.error);
  const tagError = Object.entries(errors).find(([field]) => field.startsWith("anadir"))?.[1];

  function submit(event: FormEvent) {
    event.preventDefault();
    if (apply.isPending) return;
    const anadir = addTags(chosen, draft, suggestions);
    setEmpty(!anadir.length && !removed.length);
    if (!anadir.length && !removed.length) return;
    apply.mutate({ rutas: routes.map((route) => route.id), anadir, quitar: removed });
  }

  return (
    <Dialog title={`Etiquetar ${routeCount(routes.length)}`} onClose={onClose}>
      <form noValidate onSubmit={submit} className="space-y-4">
        <TagPicker
          label="Añadir etiquetas"
          chosen={chosen}
          draft={draft}
          suggestions={suggestions}
          error={tagError}
          onChange={(next, text) => {
            setChosen(next);
            setDraft(text);
          }}
        />
        {present.size > 0 && (
          <fieldset>
            <legend className="font-semibold">Quitar etiquetas</legend>
            {[...present].map(([id, nombre]) => (
              <label key={id} className="flex items-center gap-2 py-1 wrap-anywhere">
                <input
                  type="checkbox"
                  className="size-4 shrink-0 accent-brand"
                  checked={removed.includes(id)}
                  onChange={(event) =>
                    setRemoved(
                      event.target.checked
                        ? [...removed, id]
                        : removed.filter((other) => other !== id),
                    )
                  }
                />
                {nombre}
              </label>
            ))}
          </fieldset>
        )}
        {empty && <p role="alert">Indica alguna etiqueta que añadir o quitar.</p>}
        <FormError error={apply.error} />
        <div className="flex flex-wrap gap-2">
          <SubmitButton pending={apply.isPending}>Aplicar</SubmitButton>
          <button type="button" className={secondaryButton} onClick={onClose}>
            Cancelar
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function AccessoryDialog({
  routes,
  onDone,
  onClose,
}: {
  routes: ListedRoute[];
  onDone: (message: string) => void;
  onClose: () => void;
}) {
  const accessories = useAccessories();
  const refresh = useRefresh();
  const [add, setAdd] = useState<number[]>([]);
  const [remove, setRemove] = useState<number[]>([]);
  const [empty, setEmpty] = useState(false);
  const apply = useMutation({
    mutationFn: (body: object) => api("/rutas/accesorios", { method: "POST", body }),
    onSuccess: async () => {
      await refresh();
      onDone(`Accesorios actualizados en ${routeCount(routes.length)}.`);
    },
  });
  const inUse = (accessories.data ?? []).filter((item) => item.retirado === null);
  const present = new Map(
    routes.flatMap((route) =>
      route.accesorios.map((item) => [item.id, item.modelo] as const),
    ),
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    if (apply.isPending) return;
    setEmpty(!add.length && !remove.length);
    if (!add.length && !remove.length) return;
    apply.mutate({ rutas: routes.map((route) => route.id), anadir: add, quitar: remove });
  }

  return (
    <Dialog title={`Accesorios de ${routeCount(routes.length)}`} onClose={onClose}>
      <form noValidate onSubmit={submit} className="space-y-4">
        {accessories.isPending && <Loading />}
        {accessories.isError && !accessories.data && (
          <p role="alert">{accessories.error.message}</p>
        )}
        {accessories.data && inUse.length === 0 && present.size === 0 && (
          <p>
            No tienes accesorios en uso.{" "}
            <Link to="/accesorios" className="text-brand underline">
              Créalos en Accesorios
            </Link>
            .
          </p>
        )}
        {inUse.length > 0 && (
          <fieldset>
            <legend className="font-semibold">Añadir accesorios</legend>
            {inUse.map((accessory) => (
              <label key={accessory.id} className="flex items-center gap-2 py-1 wrap-anywhere">
                <input
                  type="checkbox"
                  className="size-4 shrink-0 accent-brand"
                  checked={add.includes(accessory.id)}
                  disabled={remove.includes(accessory.id)}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    setAdd(
                      checked
                        ? [...add, accessory.id]
                        : add.filter((other) => other !== accessory.id),
                    );
                    if (checked) setRemove(remove.filter((other) => other !== accessory.id));
                  }}
                />
                {accessory.modelo}
                {accessory.tipo && (
                  <span className="text-sm text-muted">· {accessory.tipo.nombre}</span>
                )}
              </label>
            ))}
          </fieldset>
        )}
        {present.size > 0 && (
          <fieldset>
            <legend className="font-semibold">Quitar accesorios</legend>
            {[...present].map(([id, modelo]) => (
              <label key={id} className="flex items-center gap-2 py-1 wrap-anywhere">
                <input
                  type="checkbox"
                  className="size-4 shrink-0 accent-brand"
                  checked={remove.includes(id)}
                  disabled={add.includes(id)}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    setRemove(
                      checked
                        ? [...remove, id]
                        : remove.filter((other) => other !== id),
                    );
                    if (checked) setAdd(add.filter((other) => other !== id));
                  }}
                />
                {modelo}
              </label>
            ))}
          </fieldset>
        )}
        {empty && <p role="alert">Indica algún accesorio que añadir o quitar.</p>}
        <FormError error={apply.error} />
        <div className="flex flex-wrap gap-2">
          <SubmitButton pending={apply.isPending}>Aplicar</SubmitButton>
          <button type="button" className={secondaryButton} onClick={onClose}>
            Cancelar
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function TrashDialog({
  count,
  error,
  pending,
  onConfirm,
  onClose,
}: {
  count: number;
  error: Error | null;
  pending: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog title="Enviar a la papelera" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!pending) onConfirm();
        }}
      >
        <p>
          Vas a enviar {routeCount(count)} a la papelera. Podrás recuperarlas durante 30 días.
        </p>
        <FormError error={error} />
        <div className="flex flex-wrap gap-2">
          <SubmitButton pending={pending}>Enviar a la papelera</SubmitButton>
          <button type="button" className={secondaryButton} onClick={onClose}>
            Cancelar
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/** Las acciones sobre las rutas elegidas. */
export function SelectionBar({
  selected,
  limited,
  onAll,
  onDone,
  onTrashed,
  onExit,
}: {
  selected: ListedRoute[];
  limited: boolean;
  onAll: () => void;
  onDone: (message?: string) => void;
  onTrashed: (ids: number[]) => void;
  onExit: () => void;
}) {
  const [dialog, setDialog] = useState<"tags" | "accessories" | "trash" | null>(null);
  const refresh = useRefresh();
  const count = selected.length;
  const trash = useMutation({
    mutationFn: (ids: number[]) =>
      api("/rutas/papelera", { method: "POST", body: { rutas: ids } }),
    onSuccess: async (_, ids) => {
      setDialog(null);
      onTrashed(ids);
      await refresh();
    },
  });
  const send = () => trash.mutate(selected.map((route) => route.id));
  const close = () => {
    setDialog(null);
    trash.reset();
  };
  const action = `${secondaryButton} aria-disabled:cursor-not-allowed aria-disabled:opacity-50`;

  return (
    <div
      role="group"
      aria-label="Selección"
      className="mt-4 space-y-2 rounded-xl border border-line-strong bg-surface-raised p-3"
    >
      <p role="status" className="font-semibold">
        {routeCount(count)} {count === 1 ? "seleccionada" : "seleccionadas"}
        {limited && `. El máximo es de ${MAX_SELECTION} rutas a la vez`}
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={secondaryButton} onClick={onAll}>
          Seleccionar todas
        </button>
        <button
          type="button"
          className={action}
          aria-disabled={!count}
          onClick={() => count && setDialog("tags")}
        >
          Etiquetar
        </button>
        <button
          type="button"
          className={action}
          aria-disabled={!count}
          onClick={() => count && setDialog("accessories")}
        >
          Accesorios
        </button>
        <button
          type="button"
          className={action}
          aria-disabled={!count || trash.isPending}
          onClick={() => {
            if (!count || trash.isPending) return;
            // Una sola se puede deshacer: no hace falta preguntar.
            if (count === 1) send();
            else setDialog("trash");
          }}
        >
          Enviar a la papelera
        </button>
        <button type="button" className={secondaryButton} onClick={onExit}>
          Salir de la selección
        </button>
      </div>
      {trash.isError && dialog === null && <p role="alert">{trash.error.message}</p>}
      {dialog === "tags" && (
        <TagDialog
          routes={selected}
          onClose={close}
          onDone={() => {
            close();
            onDone();
          }}
        />
      )}
      {dialog === "accessories" && (
        <AccessoryDialog
          routes={selected}
          onClose={close}
          onDone={(message) => {
            close();
            onDone(message);
          }}
        />
      )}
      {dialog === "trash" && (
        <TrashDialog
          count={count}
          error={trash.error}
          pending={trash.isPending}
          onConfirm={send}
          onClose={close}
        />
      )}
    </div>
  );
}
