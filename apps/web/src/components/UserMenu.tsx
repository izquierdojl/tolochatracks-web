import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import type { Account } from "../auth/session.ts";
import { Avatar } from "./Avatar.tsx";

const option =
  "block w-full cursor-pointer rounded-lg px-3 py-2 text-left aria-[current=page]:font-semibold aria-[current=page]:text-brand";

/** Lo personal. Es una lista de enlaces que se muestra y se oculta, sin papeles de menú. */
export function UserMenu({ account, onLogout }: { account: Account; onLogout: () => void }) {
  const [open, setOpen] = useState(false);
  const { key } = useLocation();
  const [seen, setSeen] = useState(key);
  // Al cambiar de página se cierra.
  if (seen !== key) {
    setSeen(key);
    setOpen(false);
  }
  const container = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useId();

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  const links = account.cambioPendiente
    ? []
    : [
        { to: "/registro", label: "Registro" },
        { to: "/configuracion", label: "Configuración" },
        ...(account.rol === "administrador"
          ? [{ to: "/administracion/cuentas", label: "Cuentas" }]
          : []),
      ];

  return (
    <div
      ref={container}
      className="relative"
      // Sin destino no se cierra: Safari no da el foco al pulsar un enlace.
      onBlur={(event) => {
        const next = event.relatedTarget;
        if (next && !event.currentTarget.contains(next)) setOpen(false);
      }}
    >
      <button
        ref={button}
        type="button"
        aria-label={`Menú de usuario: ${account.nombre}`}
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => setOpen(!open)}
        className="flex cursor-pointer items-center gap-2 rounded-lg border border-line-strong p-1"
      >
        <Avatar
          name={account.nombre}
          // Con la contraseña temporal la API no la sirve.
          savedAt={account.cambioPendiente ? null : account.avatarEn}
          className="size-8 text-sm"
        />
        <span className="hidden max-w-40 truncate font-semibold sm:inline">{account.nombre}</span>
        <ChevronDown aria-hidden="true" className="size-4" />
      </button>
      <div
        id={panel}
        hidden={!open}
        className="absolute top-full right-0 z-20 mt-1 w-64 max-w-[calc(100vw-2rem)] rounded-xl border border-line-strong bg-surface-raised p-2 shadow-lg"
      >
        <div className="border-b border-line px-3 pb-2 wrap-anywhere">
          <span className="block font-semibold">{account.nombre}</span>
          <span className="block text-sm text-muted">{account.correo}</span>
        </div>
        <ul className="mt-1">
          {links.map(({ to, label }) => (
            <li key={to}>
              <NavLink to={to} end className={option} onClick={() => setOpen(false)}>
                {label}
              </NavLink>
            </li>
          ))}
          <li>
            <button type="button" className={option} onClick={onLogout}>
              Cerrar sesión
            </button>
          </li>
        </ul>
      </div>
    </div>
  );
}
