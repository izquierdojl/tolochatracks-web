import { useState } from "react";
import { type ListedAccount, useAccounts } from "../api/accounts.ts";
import { api } from "../api/client.ts";
import { type Account, useSession } from "../auth/session.ts";
import {
  ConfirmDialog,
  DeleteDialog,
  EmailDialog,
  NewAccountDialog,
  TemporaryDialog,
} from "../components/accounts/AccountDialogs.tsx";
import { LoadError, Loading, primaryButton, secondaryButton } from "../components/ui.tsx";

type Kind = "email" | "role" | "state" | "temporary" | "delete";
type Open =
  | { kind: "new" }
  | { kind: "password"; email: string; password: string }
  | { kind: Kind; account: ListedAccount };

/** Las fechas se muestran en la zona de quien mira. */
function dateFormatter(timeZone: string) {
  const options: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" };
  let format: Intl.DateTimeFormat;
  try {
    format = new Intl.DateTimeFormat("es-ES", { ...options, timeZone });
  } catch {
    // El navegador puede no conocer una zona que la API sí admite.
    format = new Intl.DateTimeFormat("es-ES", options);
  }
  return (instant: string) => format.format(new Date(instant));
}

function AccountItem({
  account,
  own,
  format,
  open,
}: {
  account: ListedAccount;
  own: boolean;
  format: (instant: string) => string;
  open: (kind: Kind) => void;
}) {
  const titleId = `cuenta-${account.id}`;
  const actions: [Kind, string][] = [
    ["email", "Cambiar correo"],
    // Nadie puede aplicarse a sí mismo las demás.
    ...(own
      ? []
      : ([
          ["role", account.rol === "administrador" ? "Quitar administrador" : "Hacer administrador"],
          ["state", account.activa ? "Desactivar" : "Reactivar"],
          ["temporary", "Contraseña temporal"],
          ["delete", "Eliminar"],
        ] satisfies [Kind, string][])),
  ];
  const tags = [
    own && "Tu cuenta",
    account.rol === "administrador" ? "Administrador" : "Persona",
    account.activa ? "Activa" : "Desactivada",
    account.cambioPendiente && "Cambio de contraseña pendiente",
  ].filter(Boolean);

  return (
    <li
      aria-labelledby={titleId}
      className="rounded-xl border border-line bg-surface-raised p-4 wrap-anywhere"
    >
      <h2 id={titleId} className="font-semibold text-brand">
        {account.nombre}
      </h2>
      <p>{account.correo}</p>
      <p className="text-sm font-semibold">{tags.join(" · ")}</p>
      <p className="text-sm text-muted">
        {account.zonaHoraria} · Alta: {format(account.creadaEn)} · Último acceso:{" "}
        {account.ultimoAccesoEn ? format(account.ultimoAccesoEn) : "nunca"}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {actions.map(([kind, label]) => (
          <button
            key={kind}
            type="button"
            aria-describedby={titleId}
            onClick={() => open(kind)}
            className={secondaryButton}
          >
            {label}
          </button>
        ))}
      </div>
    </li>
  );
}

function ActionDialog({
  open,
  setOpen,
}: {
  open: Open;
  setOpen: (open: Open | undefined) => void;
}) {
  const close = () => setOpen(undefined);
  const showPassword = ({ email, password }: { email: string; password: string }) =>
    setOpen({ kind: "password", email, password });

  if (open.kind === "new") return <NewAccountDialog onClose={close} onCreated={showPassword} />;
  if (open.kind === "password") return <TemporaryDialog temporary={open} onClose={close} />;

  const { account } = open;
  const patch = (body: object) => () => api(`/cuentas/${account.id}`, { method: "PATCH", body });
  switch (open.kind) {
    case "email":
      return <EmailDialog account={account} onClose={close} />;
    case "delete":
      return <DeleteDialog account={account} onClose={close} />;
    case "role": {
      const admin = account.rol === "administrador";
      return (
        <ConfirmDialog
          title={admin ? "Quitar administrador" : "Hacer administrador"}
          text={
            admin
              ? `${account.nombre} dejará de poder gestionar las cuentas.`
              : `${account.nombre} podrá gestionar todas las cuentas.`
          }
          confirm="Confirmar"
          action={patch({ rol: admin ? "persona" : "administrador" })}
          onDone={close}
          onClose={close}
        />
      );
    }
    case "state":
      return (
        <ConfirmDialog
          title={account.activa ? "Desactivar la cuenta" : "Reactivar la cuenta"}
          text={
            account.activa
              ? `${account.nombre} no podrá entrar y se cerrarán sus sesiones. Sus datos se conservan.`
              : `${account.nombre} podrá volver a entrar con su contraseña.`
          }
          confirm="Confirmar"
          action={patch({ activa: !account.activa })}
          onDone={close}
          onClose={close}
        />
      );
    case "temporary":
      return (
        <ConfirmDialog
          title="Asignar una contraseña temporal"
          text={`La contraseña actual de ${account.nombre} dejará de servir y se cerrarán sus sesiones.`}
          confirm="Generar"
          action={() =>
            api<{ claveTemporal: string }>(`/cuentas/${account.id}/clave-temporal`, {
              method: "POST",
            })
          }
          onDone={({ claveTemporal }) =>
            showPassword({ email: account.correo, password: claveTemporal })
          }
          onClose={close}
        />
      );
  }
}

function AccountList({ viewer }: { viewer: Account }) {
  const { data: accounts, isPending, isError, refetch } = useAccounts();
  const [open, setOpen] = useState<Open>();
  const format = dateFormatter(viewer.zonaHoraria);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Gestión de cuentas</h1>
        <button type="button" onClick={() => setOpen({ kind: "new" })} className={primaryButton}>
          Nueva cuenta
        </button>
      </div>
      <div className="mt-4">
        {isPending && <Loading />}
        {isError && (
          <LoadError message="No se han podido cargar las cuentas." retry={() => void refetch()} />
        )}
        {accounts && (
          <ul className="grid gap-3">
            {accounts.map((account) => (
              <AccountItem
                key={account.id}
                account={account}
                own={account.id === viewer.id}
                format={format}
                open={(kind) => setOpen({ kind, account })}
              />
            ))}
          </ul>
        )}
      </div>
      {/* La clave separa el estado de un diálogo del siguiente. */}
      {open && <ActionDialog key={open.kind} open={open} setOpen={setOpen} />}
    </>
  );
}

export function AccountsPage() {
  const { data: viewer } = useSession();
  return viewer ? <AccountList viewer={viewer} /> : null;
}
