import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { api, fieldErrors } from "../api/client.ts";
import { ACCOUNT_SCOPE, type Account, SESSION_KEY, useSession } from "../auth/session.ts";
import { PasswordForm } from "../components/PasswordForm.tsx";
import { AboutSection } from "../components/settings/AboutSection.tsx";
import { AvatarSettings } from "../components/settings/AvatarSettings.tsx";
import { ViewSettings } from "../components/settings/ViewSettings.tsx";
import { Field, FormError, LoadError, SubmitButton } from "../components/ui.tsx";

function ProfileForm({ account }: { account: Account }) {
  const client = useQueryClient();
  const [name, setName] = useState(account.nombre);
  const [zone, setZone] = useState(account.zonaHoraria);
  const zones = useQuery({
    queryKey: ["zones"],
    queryFn: () => api<{ zonas: string[] }>("/zonas-horarias"),
    staleTime: Infinity,
  });
  const save = useMutation({
    scope: ACCOUNT_SCOPE,
    // Sin conexión se intenta igual, para que se vea el error en vez de quedar en espera.
    networkMode: "always",
    mutationFn: () =>
      api<{ cuenta: Account }>("/cuenta", {
        method: "PATCH",
        body: { nombre: name, zonaHoraria: zone },
      }),
    onSuccess: ({ cuenta }) => {
      setName(cuenta.nombre);
      client.setQueryData(SESSION_KEY, cuenta);
    },
  });
  const errors = fieldErrors(save.error);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!save.isPending) save.mutate();
  }

  return (
    <form onSubmit={submit} noValidate className="max-w-md space-y-4">
      <p>
        <span className="font-semibold">Correo:</span>{" "}
        <span className="break-all">{account.correo}</span>
      </p>
      <Field label="Nombre" error={errors.nombre}>
        {(props) => (
          <input
            {...props}
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        )}
      </Field>
      <Field label="Zona horaria" error={errors.zonaHoraria}>
        {(props) => (
          <select {...props} value={zone} onChange={(e) => setZone(e.target.value)}>
            {(zones.data?.zonas ?? [zone]).map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        )}
      </Field>
      {zones.isError && (
        <LoadError
          message="No se han podido cargar las zonas horarias."
          retry={() => void zones.refetch()}
        />
      )}
      <FormError error={save.error} />
      {save.isSuccess && <p role="status">Cambios guardados.</p>}
      <SubmitButton pending={save.isPending}>Guardar datos</SubmitButton>
    </form>
  );
}

export function SettingsPage() {
  const { data: account } = useSession();
  if (!account) return null;
  const title = "mt-8 mb-3 text-lg font-semibold";
  return (
    <>
      <h1 className="text-2xl font-bold">Configuración</h1>
      <h2 className="mt-6 mb-3 text-lg font-semibold">Perfil</h2>
      <AvatarSettings account={account} />
      <div className="mt-6">
        <ProfileForm account={account} />
      </div>
      <h2 className={title}>Rutas</h2>
      <ViewSettings account={account} />
      <h2 className={title}>Contraseña</h2>
      <PasswordForm account={account} />
      <AboutSection />
    </>
  );
}
