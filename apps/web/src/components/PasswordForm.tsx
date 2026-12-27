import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { api, fieldErrors } from "../api/client.ts";
import { type Account, SESSION_KEY } from "../auth/session.ts";
import { Field, FormError, SubmitButton } from "./ui.tsx";

export function PasswordForm({ account }: { account: Account }) {
  const client = useQueryClient();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const change = useMutation({
    mutationFn: () =>
      api("/cuenta/clave", { method: "PUT", body: { actual: current, nueva: next } }),
    gcTime: 0,
    onSuccess: async () => {
      setCurrent("");
      setNext("");
      await client.invalidateQueries({ queryKey: SESSION_KEY });
    },
  });
  const errors = fieldErrors(change.error);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!change.isPending) change.mutate();
  }

  return (
    <form onSubmit={submit} noValidate className="max-w-md space-y-4">
      {/* Para que el gestor de contraseñas sepa a qué cuenta pertenece. */}
      <input type="text" autoComplete="username" value={account.correo} readOnly hidden />
      <Field label="Contraseña actual" error={errors.actual}>
        {(props) => (
          <input
            {...props}
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
        )}
      </Field>
      <Field
        label="Contraseña nueva"
        hint="De 12 a 128 caracteres. Una frase es una buena opción."
        error={errors.nueva}
      >
        {(props) => (
          <input
            {...props}
            type="password"
            autoComplete="new-password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
          />
        )}
      </Field>
      <FormError error={change.error} />
      {change.isSuccess && <p role="status">Contraseña cambiada.</p>}
      <SubmitButton pending={change.isPending}>Cambiar contraseña</SubmitButton>
    </form>
  );
}
