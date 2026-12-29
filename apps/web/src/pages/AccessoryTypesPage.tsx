import { useMutation } from "@tanstack/react-query";
import { type FormEvent, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { accessoryCount } from "../accessories/labels.ts";
import { type AccessoryType, useAccessoryTypes } from "../accessories/queries.ts";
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
import { useRefresh } from "../tracks/queries.ts";

function RenameDialog({
  type,
  onDone,
  onClose,
}: {
  type: AccessoryType;
  onDone: (message: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(type.nombre);
  const refresh = useRefresh();
  const rename = useMutation({
    mutationFn: (unir: boolean) =>
      api<AccessoryType>(`/tipos-accesorio/${type.id}`, {
        method: "PATCH",
        body: { nombre: name, ...(unir ? { unir: true } : {}) },
      }),
    onSuccess: async (_, unir) => {
      await refresh();
      onDone(unir ? "Tipos unidos." : "Tipo renombrado.");
    },
  });
  const taken = rename.error instanceof ApiError && rename.error.code === "TYPE_EXISTS";

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!rename.isPending) rename.mutate(taken);
  }

  return (
    <Dialog title={`Renombrar «${type.nombre}»`} onClose={onClose}>
      <form noValidate onSubmit={submit} className="space-y-4">
        <Field label="Nombre" error={fieldErrors(rename.error).nombre}>
          {(props) => (
            <input
              {...props}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                rename.reset();
              }}
            />
          )}
        </Field>
        {taken ? (
          <p role="alert" className="rounded-lg border-2 border-brand p-3">
            Ya tienes un tipo con ese nombre. Si continúas se unirán: los accesorios de los dos
            quedarán en «{name.trim()}». Si coinciden en una actividad por defecto, se conservará
            solo la del tipo que queda.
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
  type,
  onDone,
  onClose,
}: {
  type: AccessoryType;
  onDone: (message: string) => void;
  onClose: () => void;
}) {
  const refresh = useRefresh();
  const remove = useMutation({
    mutationFn: () => api(`/tipos-accesorio/${type.id}`, { method: "DELETE" }),
    onSuccess: async () => {
      await refresh();
      onDone("Tipo eliminado.");
    },
  });
  return (
    <Dialog title={`Eliminar «${type.nombre}»`} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!remove.isPending) remove.mutate();
        }}
      >
        <p>
          Afecta a {accessoryCount(type.accesorios)}. Los accesorios no se borran: quedan sin tipo
          y conservan sus actividades por defecto y su uso.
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

export function AccessoryTypesPage() {
  const types = useAccessoryTypes();
  const [open, setOpen] = useState<{ kind: "rename" | "delete"; type: AccessoryType } | null>(
    null,
  );
  const [message, setMessage] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const close = () => setOpen(null);
  const done = (text: string) => {
    close();
    setMessage(text);
    setTimeout(() => heading.current?.focus());
  };

  return (
    <>
      <p>
        <Link to="/accesorios" className="text-brand underline">
          Volver a los accesorios
        </Link>
      </p>
      <h1 ref={heading} tabIndex={-1} className="mt-2 text-2xl font-bold">
        Tipos de accesorio
      </h1>
      <p role="status" className="mt-2">
        {message}
      </p>
      {types.isPending && <Loading />}
      {types.isError && !types.data && (
        <LoadError message={types.error.message} retry={() => void types.refetch()} />
      )}
      {types.data?.length === 0 && (
        <p className="mt-4 max-w-prose">
          Todavía no tienes tipos. Se crean al escribir uno en la ficha de un accesorio, como
          «Zapatillas» o «Bastones».{" "}
          <Link to="/accesorios/nuevo" className="text-brand underline">
            Crear un accesorio
          </Link>
        </p>
      )}
      <ul className="mt-4 space-y-2">
        {types.data?.map((type) => (
          <li
            key={type.id}
            className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line bg-surface-raised p-3"
          >
            <div className="min-w-0 flex-1 basis-40">
              <p className="font-semibold wrap-anywhere">{type.nombre}</p>
              <p className="text-sm text-muted">{accessoryCount(type.accesorios)}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={secondaryButton}
                onClick={() => setOpen({ kind: "rename", type })}
              >
                Renombrar<span className="sr-only"> {type.nombre}</span>
              </button>
              <button
                type="button"
                className={secondaryButton}
                onClick={() => setOpen({ kind: "delete", type })}
              >
                Eliminar<span className="sr-only"> {type.nombre}</span>
              </button>
            </div>
          </li>
        ))}
      </ul>
      {open?.kind === "rename" && (
        <RenameDialog type={open.type} onDone={done} onClose={close} />
      )}
      {open?.kind === "delete" && (
        <DeleteDialog type={open.type} onDone={done} onClose={close} />
      )}
    </>
  );
}
