import { useMutation } from "@tanstack/react-query";
import { type FormEvent, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api, ApiError, fieldErrors } from "../api/client.ts";
import { Dialog } from "../components/Dialog.tsx";
import {
  Field,
  FormError,
  LoadError,
  Loading,
  secondaryButton,
  SubmitButton,
} from "../components/ui.tsx";
import { type CountedTag, useRefresh, useTags } from "../tracks/queries.ts";
import { routeCount } from "../tracks/selection.ts";

function RenameDialog({
  tag,
  onDone,
  onClose,
}: {
  tag: CountedTag;
  onDone: (message: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(tag.nombre);
  const refresh = useRefresh();
  const rename = useMutation({
    mutationFn: (unir: boolean) =>
      api(`/etiquetas/${tag.id}`, { method: "PATCH", body: { nombre: name, unir } }),
    onSuccess: async (_, unir) => {
      await refresh();
      onDone(unir ? "Etiquetas unidas." : "Etiqueta renombrada.");
    },
  });
  const taken = rename.error instanceof ApiError && rename.error.code === "TAG_EXISTS";

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!rename.isPending) rename.mutate(taken);
  }

  return (
    <Dialog title={`Renombrar «${tag.nombre}»`} onClose={onClose}>
      <form noValidate onSubmit={submit} className="space-y-4">
        <Field label="Nombre" error={fieldErrors(rename.error).nombre}>
          {(props) => (
            <input
              {...props}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                // Otro nombre: la confirmación anterior ya no vale.
                rename.reset();
              }}
            />
          )}
        </Field>
        {taken ? (
          <p role="alert" className="rounded-lg border-2 border-brand p-3">
            Ya tienes una etiqueta con ese nombre. Si continúas se unirán: sus rutas quedarán con
            una sola.
          </p>
        ) : (
          <FormError error={rename.error} />
        )}
        <div className="flex flex-wrap gap-2">
          <SubmitButton pending={rename.isPending}>{taken ? "Unir" : "Guardar"}</SubmitButton>
          <button type="button" className={secondaryButton} onClick={onClose}>
            Cancelar
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function DeleteDialog({
  tag,
  onDone,
  onClose,
}: {
  tag: CountedTag;
  onDone: (message: string) => void;
  onClose: () => void;
}) {
  const refresh = useRefresh();
  const remove = useMutation({
    mutationFn: () => api(`/etiquetas/${tag.id}`, { method: "DELETE" }),
    onSuccess: async () => {
      await refresh();
      onDone("Etiqueta eliminada.");
    },
  });

  return (
    <Dialog title={`Eliminar «${tag.nombre}»`} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!remove.isPending) remove.mutate();
        }}
      >
        <p>
          Afecta a {routeCount(tag.rutas)}. Las rutas no se borran: solo dejan de tener esta
          etiqueta.
        </p>
        <FormError error={remove.error} />
        <div className="flex flex-wrap gap-2">
          <SubmitButton pending={remove.isPending}>Eliminar</SubmitButton>
          <button type="button" className={secondaryButton} onClick={onClose}>
            Cancelar
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export function TagsPage() {
  const tags = useTags();
  const [open, setOpen] = useState<{ kind: "rename" | "delete"; tag: CountedTag } | null>(null);
  const [message, setMessage] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const close = () => setOpen(null);
  const done = (text: string) => {
    close();
    setMessage(text);
    // La fila puede haber desaparecido con su botón.
    setTimeout(() => heading.current?.focus());
  };

  return (
    <>
      <p>
        <Link to="/rutas" className="text-brand underline">
          Volver al historial
        </Link>
      </p>
      <h1 ref={heading} tabIndex={-1} className="mt-2 text-2xl font-bold">
        Etiquetas
      </h1>
      <p role="status" className="mt-2">
        {message}
      </p>
      {tags.isPending && <Loading />}
      {tags.isError && !tags.data && (
        <LoadError message={tags.error.message} retry={() => void tags.refetch()} />
      )}
      {tags.data?.length === 0 && (
        <p className="mt-4 max-w-prose">
          Todavía no tienes etiquetas. Crea la primera al editar una ruta o al seleccionar varias en
          el historial y pulsar «Etiquetar».
        </p>
      )}
      <ul className="mt-2 space-y-2">
        {tags.data?.map((tag) => (
          <li
            key={tag.id}
            className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line bg-surface-raised p-3"
          >
            <div className="min-w-0 flex-1 basis-40">
              <Link
                to={`/rutas?etiqueta=${tag.id}`}
                className="font-semibold text-brand underline wrap-anywhere"
              >
                {tag.nombre}
              </Link>
              <p className="text-sm text-muted">{routeCount(tag.rutas)}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={secondaryButton}
                onClick={() => setOpen({ kind: "rename", tag })}
              >
                Renombrar<span className="sr-only"> {tag.nombre}</span>
              </button>
              <button
                type="button"
                className={secondaryButton}
                onClick={() => setOpen({ kind: "delete", tag })}
              >
                Eliminar<span className="sr-only"> {tag.nombre}</span>
              </button>
            </div>
          </li>
        ))}
      </ul>
      {open?.kind === "rename" && <RenameDialog tag={open.tag} onDone={done} onClose={close} />}
      {open?.kind === "delete" && <DeleteDialog tag={open.tag} onDone={done} onClose={close} />}
    </>
  );
}
