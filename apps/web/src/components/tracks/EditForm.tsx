import { useMutation } from "@tanstack/react-query";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { api, fieldErrors } from "../../api/client.ts";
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
});

/** Edita en la propia página, para que Escape no descarte unas notas largas. */
export function EditForm({ route, onClose }: { route: Route; onClose: () => void }) {
  // Lo que había al abrir: solo se envía lo que se haya cambiado.
  const [initial] = useState(() => valuesOf(route));
  const [values, setValues] = useState(initial);
  const [draft, setDraft] = useState("");
  const tags = useTags();
  const refresh = useRefresh();
  const first = useRef<HTMLDivElement>(null);
  const suggestions = tags.data?.map((tag) => tag.nombre) ?? [];

  const changes = () => {
    const etiquetas = addTags(values.etiquetas, draft, suggestions);
    return {
      ...(values.nombre === initial.nombre ? {} : { nombre: values.nombre }),
      ...(values.notas === initial.notas ? {} : { notas: values.notas }),
      ...(values.actividad === initial.actividad ? {} : { actividad: values.actividad }),
      ...(etiquetas.join() === initial.etiquetas.join() ? {} : { etiquetas }),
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
            onChange={(event) =>
              setValues({ ...values, actividad: event.target.value as Activity })
            }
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
