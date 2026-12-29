import { useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAccessories } from "../accessories/queries.ts";
import { AccessoryCard } from "../components/accessories/AccessoryCard.tsx";
import {
  LoadError,
  Loading,
  primaryButton,
  secondaryButton,
} from "../components/ui.tsx";

export function AccessoriesPage() {
  const query = useAccessories();
  const location = useLocation();
  const heading = useRef<HTMLHeadingElement>(null);
  const message =
    (location.state as { message?: string } | null)?.message ?? "";
  const accessories = query.data ?? [];
  const inUse = accessories.filter((item) => item.retirado === null);
  const retired = accessories.filter((item) => item.retirado !== null);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 ref={heading} tabIndex={-1} className="text-2xl font-bold">
          Accesorios
        </h1>
        <div className="flex flex-wrap gap-2">
          <Link to="/accesorios/tipos" className={`${secondaryButton} inline-block`}>
            Tipos de accesorio
          </Link>
          <Link to="/accesorios/nuevo" className={`${primaryButton} inline-block`}>
            Nuevo accesorio
          </Link>
        </div>
      </div>
      <p role="status" className={message ? "mt-2" : "sr-only"}>
        {message}
      </p>
      {query.isPending && <Loading />}
      {query.isError && !query.data && (
        <div className="mt-4">
          <LoadError message={query.error.message} retry={() => void query.refetch()} />
        </div>
      )}
      {query.data && accessories.length === 0 && (
        <div className="mt-6 space-y-4">
          <p>
            Todavía no tienes accesorios. Añade las zapatillas, los bastones o lo que uses en tus
            rutas para ver cuánto los has usado y cuánto te cuestan.
          </p>
          <p>
            <Link to="/accesorios/nuevo" className={`${primaryButton} inline-block`}>
              Crear el primero
            </Link>
          </p>
        </div>
      )}
      {inUse.length > 0 && (
        <ul aria-label="Accesorios en uso" className="mt-4 space-y-3">
          {inUse.map((accessory) => (
            <AccessoryCard key={accessory.id} accessory={accessory} />
          ))}
        </ul>
      )}
      {retired.length > 0 && (
        <section aria-label="Retirados" className="mt-6">
          <h2 className="text-lg font-semibold">Retirados</h2>
          <ul aria-label="Accesorios retirados" className="mt-2 space-y-3">
            {retired.map((accessory) => (
              <AccessoryCard key={accessory.id} accessory={accessory} />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
