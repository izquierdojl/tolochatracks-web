import { useMutation } from "@tanstack/react-query";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  localDay,
  recalculateSelection,
  type SelectedAccessory,
} from "../../accessories/defaults.ts";
import { type Accessory, useAccessories } from "../../accessories/queries.ts";
import { api, fieldErrors } from "../../api/client.ts";
import { useSession } from "../../auth/session.ts";
import { ACTIVITIES, ACTIVITY_LABELS, type Activity } from "../../tracks/activities.ts";
import { type Statistics, useRefresh, useTags } from "../../tracks/queries.ts";
import { addTags } from "../../tracks/tagNames.ts";
import { Field, FormError, secondaryButton, SubmitButton } from "../ui.tsx";
import { TagPicker } from "./TagPicker.tsx";

type Route = Statistics["ruta"];

/** Los campos tal como se escriben. */
const valuesOf = (route: Route) => ({
  nombre: route.nombre ?? "",
  notas: route.notas ?? "",
  actividad: route.actividad,
  etiquetas: route.etiquetas.map((tag) => tag.nombre),
  accesorios: route.accesorios.map(
    ({ id, modelo, automatico }): SelectedAccessory => ({ id, modelo, automatico }),
  ),
});

/** Edita en la propia página, para que Escape no descarte unas notas largas. */
export function EditForm({ route, onClose }: { route: Route; onClose: () => void }) {
  // Lo que había al abrir: solo se envía lo que se haya cambiado.
  const [initial] = useState(() => valuesOf(route));
  const [values, setValues] = useState(initial);
  const [draft, setDraft] = useState("");
  const [touchedAccessories, setTouchedAccessories] = useState(false);
  const [accessoryNotice, setAccessoryNotice] = useState("");
  const tags = useTags();
  const accessories = useAccessories();
  const { data: account } = useSession();
  const refresh = useRefresh();
  const first = useRef<HTMLDivElement>(null);
  const suggestions = tags.data?.map((tag) => tag.nombre) ?? [];
  const timeZone = account?.zonaHoraria ?? "Europe/Madrid";
  const routeDay = localDay(route.inicio, timeZone);
  const allAccessories = accessories.data ?? [];
  const selectedIds = new Set(values.accesorios.map((item) => item.id));
  const offered = allAccessories.filter(
    (accessory) =>
      selectedIds.has(accessory.id) ||
      accessory.retirado === null ||
      accessory.retirado >= routeDay,
  );

  function noticeFor(selection: readonly SelectedAccessory[]): string {
    const initialIds = new Set(initial.accesorios.map((item) => item.id));
    const selectionIds = new Set(selection.map((item) => item.id));
    const removed = initial.accesorios
      .filter((item) => !selectionIds.has(item.id))
      .map((item) => item.modelo);
    const added = selection
      .filter((item) => !initialIds.has(item.id))
      .map((item) => item.modelo);
    const notices: string[] = [];
    if (removed.length) notices.push(`Se quitan: ${removed.join(", ")}.`);
    if (added.length) notices.push(`Se añaden: ${added.join(", ")}.`);
    return notices.join(" ");
  }

  function changeActivity(next: Activity) {
    if (next === initial.actividad && !touchedAccessories) {
      setValues((current) => ({
        ...current,
        actividad: next,
        accesorios: initial.accesorios,
      }));
      setAccessoryNotice("");
      return;
    }
    if (!accessories.data) {
      setValues((current) => ({ ...current, actividad: next }));
      setAccessoryNotice(noticeFor(values.accesorios));
      return;
    }
    const recalculated = recalculateSelection(
      values.accesorios,
      accessories.data,
      next,
      routeDay,
    );
    setValues((current) => ({
      ...current,
      actividad: next,
      accesorios: recalculated.selection,
    }));
    setAccessoryNotice(noticeFor(recalculated.selection));
  }

  function toggleAccessory(accessory: Accessory, checked: boolean) {
    setValues((current) => {
      const exists = current.accesorios.some((item) => item.id === accessory.id);
      let accesorios = current.accesorios;
      if (checked && !exists) {
        accesorios = [
          ...current.accesorios,
          { id: accessory.id, modelo: accessory.modelo, automatico: false },
        ];
      } else if (!checked) {
        accesorios = current.accesorios.filter((item) => item.id !== accessory.id);
      }
      return { ...current, accesorios };
    });
    setTouchedAccessories(true);
    setAccessoryNotice("");
  }

  const changes = () => {
    const etiquetas = addTags(values.etiquetas, draft, suggestions);
    return {
      ...(values.nombre === initial.nombre ? {} : { nombre: values.nombre }),
      ...(values.notas === initial.notas ? {} : { notas: values.notas }),
      ...(values.actividad === initial.actividad ? {} : { actividad: values.actividad }),
      ...(etiquetas.join() === initial.etiquetas.join() ? {} : { etiquetas }),
      ...(touchedAccessories
        ? { accesorios: values.accesorios.map((item) => item.id) }
        : {}),
    };
  };
  const dirty = Object.keys(changes()).length > 0;

  const save = useMutation({
    mutationFn: (body: object) => api(`/rutas/${route.id}`, { method: "PATCH", body }),
    onSuccess: async () => {
      await refresh();
      onClose();
    },
  });
  const errors = fieldErrors(save.error);
  const tagError = Object.entries(errors).find(([field]) => field.startsWith("etiquetas"))?.[1];

  useEffect(() => first.current?.querySelector("input")?.focus(), []);

  useEffect(() => {
    if (!dirty) return;
    const confirm = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", confirm);
    return () => window.removeEventListener("beforeunload", confirm);
  }, [dirty]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (save.isPending) return;
    if (dirty) save.mutate(changes());
    else onClose();
  }

  return (
    <form
      aria-label="Editar la ruta"
      noValidate
      onSubmit={submit}
      className="mt-4 space-y-4 rounded-xl border border-line bg-surface-raised p-4"
    >
      <div ref={first}>
        <Field label="Nombre" error={errors.nombre}>
          {(props) => (
            <input
              {...props}
              value={values.nombre}
              onChange={(event) => setValues({ ...values, nombre: event.target.value })}
            />
          )}
        </Field>
      </div>
      <Field label="Actividad" error={errors.actividad}>
        {(props) => (
          <select
            {...props}
            value={values.actividad}
            onChange={(event) => changeActivity(event.target.value as Activity)}
          >
            {ACTIVITIES.map((activity) => (
              <option key={activity} value={activity}>
                {ACTIVITY_LABELS[activity]}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field label="Notas" error={errors.notas}>
        {(props) => (
          <textarea
            {...props}
            rows={6}
            value={values.notas}
            onChange={(event) => setValues({ ...values, notas: event.target.value })}
          />
        )}
      </Field>
      <TagPicker
        label="Etiquetas"
        chosen={values.etiquetas}
        draft={draft}
        suggestions={suggestions}
        error={tagError}
        onChange={(etiquetas, text) => {
          setValues((current) => ({ ...current, etiquetas }));
          setDraft(text);
        }}
      />
      <fieldset className="min-w-0">
        <legend className="mb-1 font-semibold">Accesorios</legend>
        {accessories.isPending && <p className="text-sm text-muted">Cargando accesorios…</p>}
        {accessories.isError && !accessories.data && (
          <p role="alert" className="text-sm font-semibold text-brand">
            No se han podido cargar los accesorios.
          </p>
        )}
        {accessories.data && allAccessories.length === 0 && (
          <p className="text-sm">
            No tienes accesorios.{" "}
            <Link to="/accesorios" className="text-brand underline">
              Ir a Accesorios
            </Link>{" "}
            para crearlos.
          </p>
        )}
        {accessories.data && allAccessories.length > 0 && (
          <>
            {values.accesorios.length === 0 && (
              <p className="text-sm text-muted">Esta ruta no tiene accesorios.</p>
            )}
            {offered.length === 0 ? (
              <p className="text-sm text-muted">
                No hay accesorios disponibles para el día de esta ruta.{" "}
                <Link to="/accesorios" className="text-brand underline">
                  Ir a Accesorios
                </Link>
              </p>
            ) : (
              <div className="grid gap-1 sm:grid-cols-2">
                {offered.map((accessory) => {
                  const chosen = values.accesorios.find((item) => item.id === accessory.id);
                  return (
                    <label
                      key={accessory.id}
                      className="flex items-start gap-2 py-1 wrap-anywhere"
                    >
                      <input
                        type="checkbox"
                        className="mt-1 size-4 shrink-0 accent-brand"
                        checked={!!chosen}
                        onChange={(event) =>
                          toggleAccessory(accessory, event.target.checked)
                        }
                      />
                      <span className="min-w-0">
                        {accessory.modelo}
                        {accessory.tipo && (
                          <span className="text-sm text-muted"> · {accessory.tipo.nombre}</span>
                        )}
                        {accessory.retirado !== null && (
                          <span className="text-sm text-muted"> · retirado</span>
                        )}
                        {chosen?.automatico && (
                          <span className="text-sm text-muted"> · automático</span>
                        )}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </>
        )}
        {errors.accesorios && (
          <p role="alert" className="mt-1 text-sm font-semibold text-brand">
            {errors.accesorios}
          </p>
        )}
        {accessoryNotice && (
          <p role="status" className="mt-2 text-sm font-semibold">
            {accessoryNotice}
          </p>
        )}
      </fieldset>
      <FormError error={save.error} />
      <div className="flex flex-wrap gap-2">
        <SubmitButton pending={save.isPending}>Guardar</SubmitButton>
        <button type="button" className={secondaryButton} onClick={onClose}>
          Cancelar
        </button>
      </div>
      {save.isPending && <p role="status">Guardando…</p>}
    </form>
  );
}
