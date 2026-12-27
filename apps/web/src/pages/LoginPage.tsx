import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { api, ApiError, fieldErrors } from "../api/client.ts";
import { sessionExpired, setSessionExpired } from "../auth/expired.ts";
import { safeReturn, withReturn } from "../auth/returnTo.ts";
import { type Account, replaceSession, useSession } from "../auth/session.ts";
import { Field, FormError, SubmitButton } from "../components/ui.tsx";

const GUIDE = "https://github.com/izquierdojl/tolochatracks-web/blob/main/docs/instalacion.md";

export function LoginPage() {
  const client = useQueryClient();
  const { data: account } = useSession();
  const [params] = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [keep, setKeep] = useState(false);
  const login = useMutation({
    mutationFn: () =>
      api<{ cuenta: Account }>("/sesion", {
        method: "POST",
        body: { correo: email, clave: password, mantener: keep },
      }),
    gcTime: 0,
    onSuccess: ({ cuenta }) => {
      setSessionExpired(false);
      replaceSession(client, cuenta);
    },
  });
  const errors = fieldErrors(login.error);

  if (account) {
    const target = safeReturn(params.get("volver"), window.location.origin);
    return (
      <Navigate
        to={account.cambioPendiente ? withReturn("/cambiar-clave", target) : target}
        replace
      />
    );
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!login.isPending) login.mutate();
  }

  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-2xl font-bold">Entrar</h1>
      {sessionExpired() && (
        <p role="status" className="mt-3 rounded-lg border-2 border-brand p-3">
          Tu sesión ha caducado. Vuelve a entrar.
        </p>
      )}
      <form onSubmit={submit} noValidate className="mt-4 space-y-4">
        <Field label="Correo" error={errors.correo}>
          {(props) => (
            <input
              {...props}
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          )}
        </Field>
        <Field label="Contraseña" error={errors.clave}>
          {(props) => (
            <input
              {...props}
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
        </Field>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={keep}
            onChange={(e) => setKeep(e.target.checked)}
            className="size-4 accent-brand"
          />
          Mantener la sesión iniciada
        </label>
        <FormError error={login.error}>
          {login.error instanceof ApiError && login.error.code === "HTTPS_REQUIRED" && (
            <p className="mt-2">
              <a href={GUIDE} rel="noreferrer" className="text-brand underline">
                Consulta la guía de instalación
              </a>
            </p>
          )}
        </FormError>
        <SubmitButton pending={login.isPending}>Entrar</SubmitButton>
      </form>
    </div>
  );
}
