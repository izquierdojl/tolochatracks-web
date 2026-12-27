import { useMutation } from "@tanstack/react-query";
import { Link, NavLink, Outlet } from "react-router-dom";
import { api } from "../api/client.ts";
import { useSession } from "../auth/session.ts";
import { ServiceNotice } from "./ServiceNotice.tsx";
import { ThemeSelector } from "./ThemeSelector.tsx";
import { secondaryButton } from "./ui.tsx";

const links = [
  { to: "/", label: "Inicio" },
  { to: "/acerca", label: "Acerca de" },
];

const linkClass =
  "rounded-lg px-3 py-2 text-muted aria-[current=page]:font-semibold aria-[current=page]:text-brand";

export function Layout() {
  const { data: account } = useSession();
  const logout = useMutation({
    mutationFn: () => api("/sesion", { method: "DELETE" }),
    // Al recargar no queda en memoria nada de la cuenta.
    onSuccess: () => window.location.assign("/"),
  });
  const shown = [
    ...links,
    ...(account
      ? [
          { to: "/rutas", label: "Rutas" },
          { to: "/importar", label: "Importar" },
          { to: "/cuenta", label: "Mi cuenta" },
        ]
      : []),
    ...(account?.rol === "administrador"
      ? [{ to: "/administracion/cuentas", label: "Cuentas" }]
      : []),
  ];

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#contenido"
        className="sr-only rounded-lg bg-brand font-semibold text-on-brand focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-10 focus:px-4 focus:py-2"
      >
        Saltar al contenido principal
      </a>
      <header className="border-b border-line bg-surface-raised">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <span className="flex items-center gap-2 text-lg font-bold">
            <img src="/emblema.svg" alt="Emblema de TolochaTracks" className="size-9" />
            TolochaTracks
          </span>
          <nav aria-label="Principal" className="flex flex-wrap gap-1">
            {shown.map(({ to, label }) => (
              <NavLink key={to} to={to} end className={linkClass}>
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2">
            <ThemeSelector />
            {account === null && (
              <Link to="/acceso" className={`${linkClass} underline`}>
                Entrar
              </Link>
            )}
            {account && (
              <>
                <span className="max-w-40 truncate font-semibold" title={account.nombre}>
                  {account.nombre}
                </span>
                <button
                  type="button"
                  onClick={() => logout.mutate()}
                  className={secondaryButton}
                >
                  Cerrar sesión
                </button>
              </>
            )}
          </div>
        </div>
      </header>
      <main id="contenido" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <ServiceNotice />
        {logout.isError && (
          <p role="alert" className="mb-4">
            No se ha podido cerrar la sesión. Inténtalo de nuevo.
          </p>
        )}
        <Outlet />
      </main>
      <footer className="border-t border-line px-4 py-4 text-center text-sm text-muted">
        Desde la sierra de Tolocha, en el Bajo Aragón.
      </footer>
    </div>
  );
}
