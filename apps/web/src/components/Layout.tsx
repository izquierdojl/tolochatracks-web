import { NavLink, Outlet } from "react-router-dom";
import { ServiceNotice } from "./ServiceNotice.tsx";
import { ThemeSelector } from "./ThemeSelector.tsx";

const links = [
  { to: "/", label: "Inicio" },
  { to: "/acerca", label: "Acerca de" },
];

export function Layout() {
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
          <nav aria-label="Principal" className="flex gap-1">
            {links.map(({ to, label }) => (
              <NavLink
                key={to}
                to={to}
                end
                className="rounded-lg px-3 py-2 text-muted aria-[current=page]:font-semibold aria-[current=page]:text-brand"
              >
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto">
            <ThemeSelector />
          </div>
        </div>
      </header>
      <main id="contenido" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <ServiceNotice />
        <Outlet />
      </main>
      <footer className="border-t border-line px-4 py-4 text-center text-sm text-muted">
        Desde la sierra de Tolocha, en el Bajo Aragón.
      </footer>
    </div>
  );
}
