import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { todayIn } from "../accessories/defaults.ts";
import { activityNames } from "../accessories/labels.ts";
import { formatPrice } from "../accessories/price.ts";
import {
  type Accessory,
  useAccessory,
  usePreviousRoutes,
} from "../accessories/queries.ts";
import { ApiError, api } from "../api/client.ts";
import { useSession } from "../auth/session.ts";
import { ActivityChecks } from "../components/accessories/Activities.tsx";
import { AccessoryForm, type AccessoryPayload } from "../components/accessories/AccessoryForm.tsx";
import { AccessoryUsageFigures } from "../components/accessories/AccessoryUsage.tsx";
import { PhotoEditor } from "../components/accessories/PhotoEditor.tsx";
import { Dialog } from "../components/Dialog.tsx";
import {
  Field,
  FormError,
  LoadError,
  Loading,
  secondaryButton,
  SubmitButton,
} from "../components/ui.tsx";
import { isDate, longDate } from "../tracks/dates.ts";
import type { Activity } from "../tracks/activities.ts";
import { useRefresh } from "../tracks/queries.ts";

const MAX_ID = 4_294_967_295;

function AccessoryNotFound() {
  return (
    <>
      <h1 className="text-2xl font-bold">El accesorio no existe</h1>
      <p className="mt-3">
        <Link to="/accesorios" className="text-brand underline">
          Volver a los accesorios
        </Link>
      </p>
    </>
  );
}

function NewAccessory() {
  const navigate = useNavigate();
  const [pendingPhoto, setPendingPhoto] = useState<Blob | null>(null);

  const save = (payload: AccessoryPayload, sustituir: boolean) =>
    api<Accessory>("/accesorios", {
      method: "POST",
      body: { ...payload, ...(sustituir ? { sustituir: true } : {}) },
    });

  async function saved(accessory: Accessory) {
    if (pendingPhoto) {
      try {
        await api(`/accesorios/${accessory.id}/foto`, {
          method: "PUT",
          body: pendingPhoto,
        });
      } catch (cause) {
        navigate(`/accesorios/${accessory.id}`, {
          replace: true,
          state: {
            photoError: `El accesorio se ha creado, pero no se ha podido guardar la foto: ${
              cause instanceof Error ? cause.message : "error desconocido"
            }`,
          },
        });
        return;
      }
    }
    navigate(`/accesorios/${accessory.id}`, {
      replace: true,
      state: { message: "Accesorio creado." },
    });
  }

  return (
    <>
      <p>
        <Link to="/accesorios" className="text-brand underline">
          Volver a los accesorios
        </Link>
      </p>
      <h1 className="mt-2 text-2xl font-bold">Nuevo accesorio</h1>
      <AccessoryForm
        save={save}
        onSaved={saved}
        onCancel={() => navigate("/accesorios")}
        photo={(modelo) => (
          <PhotoEditor
            modelo={modelo}
            fotoEn={null}
            pending={pendingPhoto}
            onPending={setPendingPhoto}
          />
        )}
      />
    </>
  );
}

function RetireDialog({
  accessory,
  onDone,
  onClose,
}: {
  accessory: Accessory;
  onDone: (updated: Accessory) => void | Promise<void>;
  onClose: () => void;
}) {
  const { data: account } = useSession();
  const [fecha, setFecha] = useState(() =>
    todayIn(account?.zonaHoraria ?? "Europe/Madrid"),
  );
  const retire = useMutation({
    mutationFn: () =>
      api<Accessory>(`/accesorios/${accessory.id}/retirada`, {
        method: "PUT",
        body: { fecha },
      }),
    onSuccess: async (updated) => {
      await onDone(updated);
    },
  });

  return (
    <Dialog title="Retirar accesorio" onClose={onClose}>
      <form
        noValidate
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!retire.isPending) retire.mutate();
        }}
      >
        <p>
          El accesorio queda marcado como retirado y deja de usarse por defecto. Conserva su
          historial y sus cifras.
        </p>
        <Field label="Fecha de retirada" error={retire.error instanceof ApiError ? retire.error.fields.fecha : undefined}>
          {(props) => (
            <input
              {...props}
              type="date"
              value={fecha}
              onChange={(event) => setFecha(event.target.value)}
            />
          )}
        </Field>
        <FormError error={retire.error} />
        <div className="flex flex-wrap gap-2">
          <SubmitButton pending={retire.isPending}>Retirar</SubmitButton>
          <button type="button" className={secondaryButton} onClick={onClose}>
            Cancelar
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function DeleteDialog({
  accessory,
  onClose,
}: {
  accessory: Accessory;
  onClose: () => void;
}) {
  const refresh = useRefresh();
  const navigate = useNavigate();
  const count = accessory.rutas;
  const remove = useMutation({
    mutationFn: () => api(`/accesorios/${accessory.id}`, { method: "DELETE" }),
    onSuccess: async () => {
      await refresh();
      navigate("/accesorios", { state: { message: "Accesorio eliminado." } });
    },
  });
  return (
    <Dialog title="Eliminar accesorio" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!remove.isPending) remove.mutate();
        }}
      >
        <p>
          Afecta a {count} {count === 1 ? "ruta" : "rutas"}. Las rutas no se borran: solo dejan de
          tener este accesorio.
        </p>
        <p>
          No se puede deshacer. Si quieres conservar su historial, puedes retirarlo en lugar de
          eliminarlo.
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

function PreviousRoutesDialog({
  accessory,
  onDone,
  onClose,
}: {
  accessory: Accessory;
  onDone: (count: number) => void | Promise<void>;
  onClose: () => void;
}) {
  const [desde, setDesde] = useState(accessory.adquirido);
  const [activities, setActivities] = useState<Activity[]>(accessory.actividades);
  const valid = isDate(desde) && activities.length > 0;
  const count = usePreviousRoutes(accessory.id, desde, activities, valid);
  const add = useMutation({
    mutationFn: () =>
      api<{ rutas: number }>(`/accesorios/${accessory.id}/rutas-anteriores`, {
        method: "POST",
        body: { desde, actividades: activities },
      }),
    onSuccess: async ({ rutas }) => {
      await onDone(rutas);
    },
  });
  const rutas = count.data?.rutas ?? 0;
  const canConfirm = valid && !count.isPending && count.data?.rutas !== undefined && rutas > 0;
  let summary: string;
  if (!isDate(desde)) summary = "Escribe una fecha válida.";
  else if (!activities.length) summary = "Elige al menos una actividad.";
  else if (count.isPending) summary = "Contando rutas…";
  else if (count.isError) summary = count.error.message;
  else if (rutas === 0) summary = "Ninguna ruta cumple lo elegido.";
  else summary = `Se añadirá a ${rutas} ${rutas === 1 ? "ruta" : "rutas"}.`;

  return (
    <Dialog title="Añadir a rutas anteriores" onClose={onClose}>
      <form
        noValidate
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (canConfirm && !add.isPending) add.mutate();
        }}
      >
        <p>
          Se añadirá como puesto a mano a las rutas del historial que cumplan, desde la fecha de
          adquisición y de las actividades elegidas. Las que ya lo tengan no cambian.
        </p>
        <Field label="Desde" error={desde && !isDate(desde) ? "La fecha no es válida" : undefined}>
          {(props) => (
            <input
              {...props}
              type="date"
              value={desde}
              onChange={(event) => setDesde(event.target.value)}
            />
          )}
        </Field>
        <ActivityChecks
          label="Actividades"
          value={activities}
          onChange={(next) => setActivities(next)}
        />
        <p role="status" className="font-semibold">
          {summary}
        </p>
        {count.isError && (
          <button type="button" className={secondaryButton} onClick={() => void count.refetch()}>
            Reintentar
          </button>
        )}
        <FormError error={add.error} />
        <div className="flex flex-wrap gap-2">
          <SubmitButton
            pending={add.isPending}
            disabled={!canConfirm || add.isPending}
          >
            Confirmar y añadir
          </SubmitButton>
          <button type="button" className={secondaryButton} onClick={onClose}>
            Cancelar
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function AccessoryDetail({ id }: { id: number }) {
  const query = useAccessory(id);
  const client = useQueryClient();
  const refresh = useRefresh();
  const navigate = useNavigate();
  const location = useLocation();
  const initial = location.state as { message?: string; photoError?: string } | null;
  const [message, setMessage] = useState(initial?.message ?? "");
  const [photoError, setPhotoError] = useState(initial?.photoError ?? "");
  const [editing, setEditing] = useState(false);
  const [dialog, setDialog] = useState<"retire" | "delete" | "previous" | null>(null);

  useEffect(() => {
    if (location.state) void navigate(location, { replace: true, state: null });
  }, [location, navigate]);

  const reactivate = useMutation({
    mutationFn: () =>
      api<Accessory>(`/accesorios/${id}/retirada`, { method: "DELETE" }),
    onSuccess: async (updated) => {
      client.setQueryData(["accessories", id], updated);
      setMessage("Accesorio reactivado.");
      await refresh();
    },
  });

  const missing = query.error instanceof ApiError && query.error.status === 404;
  if (missing) return <AccessoryNotFound />;
  if (query.isPending) return <Loading />;
  if (query.isError && !query.data) {
    return <LoadError message={query.error.message} retry={() => void query.refetch()} />;
  }
  const accessory = query.data!;

  const update = async (updated: Accessory) => {
    client.setQueryData(["accessories", id], updated);
    await refresh();
  };

  const save = (payload: AccessoryPayload, sustituir: boolean) =>
    api<Accessory>(`/accesorios/${id}`, {
      method: "PATCH",
      body: { ...payload, ...(sustituir ? { sustituir: true } : {}) },
    });

  return (
    <>
      <p>
        <Link to="/accesorios" className="text-brand underline">
          Volver a los accesorios
        </Link>
      </p>
      <header className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold wrap-anywhere">{accessory.modelo}</h1>
          {accessory.retirado !== null && (
            <p className="text-muted">Retirado desde el {longDate(accessory.retirado)}</p>
          )}
        </div>
      </header>
      <p role="status" className={message ? "mt-2" : "sr-only"}>
        {message}
      </p>
      {photoError && (
        <p role="alert" className="mt-2 rounded-lg border-2 border-brand p-3">
          {photoError}
        </p>
      )}
      {editing ? (
        <AccessoryForm
          initial={accessory}
          save={save}
          onSaved={async (updated) => {
            client.setQueryData(["accessories", id], updated);
            setEditing(false);
            setMessage("Accesorio guardado.");
            await refresh();
          }}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <div className="mt-4 space-y-4">
          <PhotoEditor
            accessoryId={id}
            modelo={accessory.modelo}
            fotoEn={accessory.fotoEn}
            pending={null}
            onPending={() => {}}
            onUpdated={async (updated) => {
              if (updated) {
                client.setQueryData(["accessories", id], updated);
                setPhotoError("");
              }
              await refresh();
            }}
          />
          <section
            aria-label="Datos del accesorio"
            className="space-y-3 rounded-xl border border-line bg-surface-raised p-3"
          >
            <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted">Tipo</dt>
                <dd className="font-semibold wrap-anywhere">
                  {accessory.tipo?.nombre ?? "Sin tipo"}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Actividades por defecto</dt>
                <dd className="font-semibold wrap-anywhere">
                  {activityNames(accessory.actividades)}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Precio</dt>
                <dd className="font-semibold">{formatPrice(accessory.precioCentimos)}</dd>
              </div>
              {accessory.retirado !== null && (
                <div>
                  <dt className="text-muted">Retirado</dt>
                  <dd className="font-semibold">Retirado el {longDate(accessory.retirado)}</dd>
                </div>
              )}
            </dl>
            {accessory.descripcion && (
              <div>
                <h2 className="font-semibold">Descripción</h2>
                <p className="whitespace-pre-wrap wrap-anywhere">{accessory.descripcion}</p>
              </div>
            )}
          </section>
          <section
            aria-label="Cifras de uso"
            className="rounded-xl border border-line bg-surface-raised p-3"
          >
            <h2 className="mb-2 font-semibold">Uso</h2>
            <AccessoryUsageFigures adquirido={accessory.adquirido} usage={accessory.uso} />
          </section>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={secondaryButton} onClick={() => setEditing(true)}>
              Editar
            </button>
            {accessory.retirado === null ? (
              <button
                type="button"
                className={secondaryButton}
                onClick={() => setDialog("retire")}
              >
                Retirar
              </button>
            ) : (
              <button
                type="button"
                className={secondaryButton}
                aria-disabled={reactivate.isPending}
                onClick={() => !reactivate.isPending && reactivate.mutate()}
              >
                Reactivar
              </button>
            )}
            <button
              type="button"
              className={secondaryButton}
              onClick={() => setDialog("previous")}
            >
              Añadir a rutas anteriores
            </button>
            <button
              type="button"
              className={secondaryButton}
              onClick={() => setDialog("delete")}
            >
              Eliminar
            </button>
          </div>
          {reactivate.isError && (
            <p role="alert" className="text-sm font-semibold text-brand">
              {reactivate.error.message}
            </p>
          )}
          {dialog === "retire" && (
            <RetireDialog
              accessory={accessory}
              onClose={() => setDialog(null)}
              onDone={async (updated) => {
                setDialog(null);
                setMessage("Accesorio retirado.");
                await update(updated);
              }}
            />
          )}
          {dialog === "delete" && (
            <DeleteDialog accessory={accessory} onClose={() => setDialog(null)} />
          )}
          {dialog === "previous" && (
            <PreviousRoutesDialog
              accessory={accessory}
              onClose={() => setDialog(null)}
              onDone={async (count) => {
                setDialog(null);
                setMessage(
                  count === 1
                    ? "Se ha añadido a 1 ruta."
                    : `Se han añadido a ${count} rutas.`,
                );
                await refresh();
              }}
            />
          )}
        </div>
      )}
      {!editing && (
        <p className="mt-4">
          <Link to="/accesorios/tipos" className={`${secondaryButton} inline-block`}>
            Gestionar los tipos
          </Link>
        </p>
      )}
    </>
  );
}

export function AccessoryPage() {
  const { id } = useParams();
  if (id === undefined) return <NewAccessory />;
  if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > MAX_ID) return <AccessoryNotFound />;
  return <AccessoryDetail key={id} id={Number(id)} />;
}
