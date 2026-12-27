import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { prepareAvatar } from "../../account/avatar.ts";
import { api } from "../../api/client.ts";
import { ACCOUNT_SCOPE, type Account, SESSION_KEY } from "../../auth/session.ts";
import { Avatar } from "../Avatar.tsx";
import { FormError, secondaryButton } from "../ui.tsx";

/** Se guarda al elegir la foto. Con `null`, se quita. */
export function AvatarSettings({ account }: { account: Account }) {
  const client = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const choose = useRef<HTMLButtonElement>(null);
  const save = useMutation({
    scope: ACCOUNT_SCOPE,
    // Sin conexión se intenta igual, para que se vea el error en vez de quedar en espera.
    networkMode: "always",
    mutationFn: async (file: File | null) =>
      api<{ cuenta: Account }>(
        "/cuenta/avatar",
        file ? { method: "PUT", body: await prepareAvatar(file) } : { method: "DELETE" },
      ),
    onSuccess: ({ cuenta }) => {
      client.setQueryData(SESSION_KEY, cuenta);
      // «Quitar» desaparece: el foco pasa al otro botón.
      if (!cuenta.avatarEn) choose.current?.focus();
    },
  });
  const send = (file: File | null) => {
    if (!save.isPending) save.mutate(file);
  };

  return (
    <div className="max-w-md space-y-3">
      <div className="flex flex-wrap items-center gap-4">
        <Avatar name={account.nombre} savedAt={account.avatarEn} className="size-24 text-3xl" />
        <div className="flex flex-wrap gap-2">
          <button
            ref={choose}
            type="button"
            className={secondaryButton}
            aria-disabled={save.isPending}
            onClick={() => !save.isPending && input.current?.click()}
          >
            Elegir foto
          </button>
          {account.avatarEn && (
            <button
              type="button"
              className={secondaryButton}
              aria-disabled={save.isPending}
              onClick={() => send(null)}
            >
              Quitar
            </button>
          )}
          <input
            ref={input}
            type="file"
            accept="image/*"
            aria-label="Foto para el avatar"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              // Vacío, para poder repetir el mismo archivo.
              event.target.value = "";
              if (file) send(file);
            }}
          />
        </div>
      </div>
      <FormError error={save.error} />
      {save.isSuccess && (
        <p role="status">{save.variables ? "Avatar guardado." : "Avatar quitado."}</p>
      )}
    </div>
  );
}
