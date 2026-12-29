import { useMutation } from "@tanstack/react-query";
import { type FormEvent, type ReactNode, useState } from "react";
import { parsePrice, priceInput } from "../../accessories/price.ts";
import { todayIn } from "../../accessories/defaults.ts";
import {
  type Accessory,
  useAccessoryTypes,
} from "../../accessories/queries.ts";
import { ApiError, fieldErrors } from "../../api/client.ts";
import { useSession } from "../../auth/session.ts";
import { type Activity } from "../../tracks/activities.ts";
import {
  Field,
  FormError,
  secondaryButton,
  SubmitButton,
} from "../ui.tsx";
import { ActivityChecks } from "./Activities.tsx";
import { TypeField } from "./TypeField.tsx";

export interface AccessoryPayload {
  modelo: string;
  precioCentimos: number;
  adquirido: string;
  descripcion: string | null;
  tipo: string | null;
  actividades: Activity[];
}

const text = (value: string) => value.trim() || null;

export function AccessoryForm({
  initial,
  save,
  onSaved,
  onCancel,
  photo,
}: {
  initial?: Accessory;
  save: (payload: AccessoryPayload, sustituir: boolean) => Promise<Accessory>;
  onSaved: (accessory: Accessory) => void | Promise<void>;
  onCancel: () => void;
  photo?: (modelo: string) => ReactNode;
}) {
  const { data: account } = useSession();
  const types = useAccessoryTypes();
  const [values, setValues] = useState(() => ({
    modelo: initial?.modelo ?? "",
    tipo: initial?.tipo?.nombre ?? "",
    precio: initial ? priceInput(initial.precioCentimos) : "",
    adquirido: initial?.adquirido ?? todayIn(account?.zonaHoraria ?? "Europe/Madrid"),
    descripcion: initial?.descripcion ?? "",
    actividades: initial?.actividades ?? [],
  }));
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});
  const saveMutation = useMutation({
    mutationFn: ({ payload, sustituir }: { payload: AccessoryPayload; sustituir: boolean }) =>
      save(payload, sustituir),
    onSuccess: async (accessory) => {
      await onSaved(accessory);
    },
  });
  const errors = { ...fieldErrors(saveMutation.error), ...localErrors };
  const conflict =
    saveMutation.error instanceof ApiError && saveMutation.error.code === "DEFAULT_IN_USE"
      ? saveMutation.error.details.filter((detail) => detail.field === "sustituir")
      : [];
  const suggestions = types.data?.map((item) => item.nombre) ?? [];

  function update(patch: Partial<typeof values>) {
    setValues((current) => ({ ...current, ...patch }));
    setLocalErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch)) delete next[key];
      return next;
    });
    if (!saveMutation.isPending) saveMutation.reset();
  }

  function run(sustituir: boolean) {
    if (saveMutation.isPending) return;
    const cents = parsePrice(values.precio);
    const nextErrors: Record<string, string> = {};
    if (!values.modelo.trim()) nextErrors.modelo = "Es obligatorio";
    if (cents === null) nextErrors.precioCentimos = "Escribe un precio válido, por ejemplo 129,95";
    if (!values.adquirido) nextErrors.adquirido = "Es obligatorio";
    setLocalErrors(nextErrors);
    if (Object.keys(nextErrors).length || cents === null) return;
    saveMutation.mutate({
      sustituir,
      payload: {
        modelo: values.modelo,
        precioCentimos: cents,
        adquirido: values.adquirido,
        descripcion: text(values.descripcion),
        tipo: text(values.tipo),
        actividades: values.actividades,
      },
    });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    run(false);
  }

  return (
    <form
      aria-label={initial ? "Editar el accesorio" : "Nuevo accesorio"}
      noValidate
      onSubmit={submit}
      className="mt-4 space-y-4 rounded-xl border border-line bg-surface-raised p-4"
    >
      {photo?.(values.modelo)}
      <Field label="Modelo" error={errors.modelo}>
        {(props) => (
          <input
            {...props}
            value={values.modelo}
            maxLength={100}
            onChange={(event) => update({ modelo: event.target.value })}
          />
        )}
      </Field>
      <TypeField
        value={values.tipo}
        suggestions={suggestions}
        error={errors.tipo}
        onChange={(tipo) => update({ tipo })}
      />
      <Field
        label="Precio en euros"
        error={errors.precioCentimos}
        hint="Por ejemplo, 129,95 o 129.95."
      >
        {(props) => (
          <input
            {...props}
            inputMode="decimal"
            value={values.precio}
            onChange={(event) => update({ precio: event.target.value })}
          />
        )}
      </Field>
      <Field label="Fecha de adquisición" error={errors.adquirido}>
        {(props) => (
          <input
            {...props}
            type="date"
            value={values.adquirido}
            onChange={(event) => update({ adquirido: event.target.value })}
          />
        )}
      </Field>
      <Field label="Descripción" error={errors.descripcion}>
        {(props) => (
          <textarea
            {...props}
            rows={3}
            maxLength={1000}
            value={values.descripcion}
            onChange={(event) => update({ descripcion: event.target.value })}
          />
        )}
      </Field>
      <ActivityChecks
        label="Actividades por defecto"
        value={values.actividades}
        error={errors.actividades}
        onChange={(actividades) => update({ actividades })}
      />
      {conflict.length > 0 ? (
        <div role="alert" className="rounded-lg border-2 border-brand p-3">
          <p>Hay otro accesorio del mismo tipo que ya es por defecto en esa actividad.</p>
          <ul className="mt-1 list-inside list-disc">
            {conflict.map((detail, index) => (
              <li key={index}>{detail.message}</li>
            ))}
          </ul>
          <p className="mt-1">
            Si confirmas, dejarán de serlo en esas actividades. Las rutas que ya los tienen no
            cambian.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <SubmitButton
              type="button"
              pending={saveMutation.isPending}
              onClick={() => run(true)}
            >
              Sustituir
            </SubmitButton>
            <button
              type="button"
              className={secondaryButton}
              onClick={() => saveMutation.reset()}
            >
              No sustituir
            </button>
          </div>
        </div>
      ) : (
        <FormError error={saveMutation.error} />
      )}
      <div className="flex flex-wrap gap-2">
        <SubmitButton pending={saveMutation.isPending}>Guardar</SubmitButton>
        <button type="button" className={secondaryButton} onClick={onCancel}>
          Cancelar
        </button>
      </div>
      {saveMutation.isPending && <p role="status">Guardando…</p>}
    </form>
  );
}
