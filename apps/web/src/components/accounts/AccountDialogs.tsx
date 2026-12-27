import { type FormEvent, useState } from "react";
import { type ListedAccount, useAccountAction } from "../../api/accounts.ts";
import { api, fieldErrors } from "../../api/client.ts";
import { Dialog } from "../Dialog.tsx";
import {
  Field,
  FormError,
  primaryButton,
  secondaryButton,
  SubmitButton,
} from "../ui.tsx";

interface Temporary {
  email: string;
  password: string;
}

function Actions({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <button type="button" onClick={onClose} className={secondaryButton}>
        Cancelar
      </button>
      {children}
    </div>
  );
}

export function NewAccountDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (temporary: Temporary) => void;
}) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState("persona");
  const create = useAccountAction(
    () =>
      api<{ cuenta: ListedAccount; claveTemporal: string }>("/cuentas", {
        method: "POST",
        body: { correo: email, nombre: name, rol: role },
      }),
    ({ cuenta, claveTemporal }) => onCreated({ email: cuenta.correo, password: claveTemporal }),
  );
  const errors = fieldErrors(create.error);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!create.isPending) create.mutate(undefined);
  }

  return (
    <Dialog title="Nueva cuenta" onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Correo" error={errors.correo}>
          {(props) => (
            <input
              {...props}
              type="email"
              autoComplete="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          )}
        </Field>
        <Field label="Nombre" error={errors.nombre}>
          {(props) => (
            <input
              {...props}
              autoComplete="off"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          )}
        </Field>
        <Field label="Rol" error={errors.rol}>
          {(props) => (
            <select {...props} value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="persona">Persona</option>
              <option value="administrador">Administrador</option>
            </select>
          )}
        </Field>
        <FormError error={create.error} />
        <Actions onClose={onClose}>
          <SubmitButton pending={create.isPending}>Crear cuenta</SubmitButton>
        </Actions>
      </form>
    </Dialog>
  );
}

export function EmailDialog({
  account,
  onClose,
}: {
  account: ListedAccount;
  onClose: () => void;
}) {
  const [email, setEmail] = useState(account.correo);
  const save = useAccountAction(
    () => api(`/cuentas/${account.id}`, { method: "PATCH", body: { correo: email } }),
    onClose,
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!save.isPending) save.mutate(undefined);
  }

  return (
    <Dialog title={`Cambiar el correo de ${account.nombre}`} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Correo nuevo" error={fieldErrors(save.error).correo}>
          {(props) => (
            <input
              {...props}
              type="email"
              autoComplete="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          )}
        </Field>
        <FormError error={save.error} />
        <Actions onClose={onClose}>
          <SubmitButton pending={save.isPending}>Guardar</SubmitButton>
        </Actions>
      </form>
    </Dialog>
  );
}

export function ConfirmDialog<Result>({
  title,
  text,
  confirm,
  action,
  onDone,
  onClose,
}: {
  title: string;
  text: string;
  confirm: string;
  action: () => Promise<Result>;
  onDone: (result: Result) => void;
  onClose: () => void;
}) {
  const run = useAccountAction(action, onDone);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!run.isPending) run.mutate(undefined);
  }

  return (
    <Dialog title={title} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p>{text}</p>
        <FormError error={run.error} />
        <Actions onClose={onClose}>
          <SubmitButton pending={run.isPending}>{confirm}</SubmitButton>
        </Actions>
      </form>
    </Dialog>
  );
}

export function DeleteDialog({
  account,
  onClose,
}: {
  account: ListedAccount;
  onClose: () => void;
}) {
  const [email, setEmail] = useState("");
  const matches = email.trim().toLowerCase() === account.correo;
  const remove = useAccountAction(
    () => api(`/cuentas/${account.id}/eliminar`, { method: "POST", body: { correo: email } }),
    onClose,
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    if (matches && !remove.isPending) remove.mutate(undefined);
  }

  return (
    <Dialog title={`Eliminar la cuenta de ${account.nombre}`} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <p>
          Es definitivo: se borran la cuenta y todos sus datos, y no se pueden recuperar. Para
          confirmarlo, escribe <strong className="break-all">{account.correo}</strong>.
        </p>
        <Field label="Correo de la cuenta" error={fieldErrors(remove.error).correo}>
          {(props) => (
            <input
              {...props}
              type="email"
              autoComplete="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          )}
        </Field>
        <FormError error={remove.error} />
        <Actions onClose={onClose}>
          <SubmitButton pending={remove.isPending} disabled={!matches}>
            Eliminar definitivamente
          </SubmitButton>
        </Actions>
      </form>
    </Dialog>
  );
}

export function TemporaryDialog({
  temporary,
  onClose,
}: {
  temporary: Temporary;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState<string>();

  async function copy() {
    try {
      await navigator.clipboard.writeText(temporary.password);
      setCopied("Copiada.");
    } catch {
      // Sin HTTPS el navegador no ofrece el portapapeles.
      setCopied("No se ha podido copiar: selecciónala y cópiala.");
    }
  }

  return (
    <Dialog title="Contraseña temporal" onClose={onClose}>
      <div className="space-y-4">
        <p>
          Entrégala a <strong className="break-all">{temporary.email}</strong>. No volverá a
          mostrarse. Caduca a los 7 días.
        </p>
        <p>
          <code className="block rounded-lg border border-line-strong bg-surface p-3 text-center text-lg select-all">
            {temporary.password}
          </code>
        </p>
        <p role="status">{copied}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={() => void copy()} className={secondaryButton}>
            Copiar
          </button>
          <button type="button" onClick={onClose} className={primaryButton}>
            Cerrar
          </button>
        </div>
      </div>
    </Dialog>
  );
}
