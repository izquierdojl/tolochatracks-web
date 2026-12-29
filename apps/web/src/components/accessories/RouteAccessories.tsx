import { Link } from "react-router-dom";
import type { RouteAccessory } from "../../accessories/queries.ts";

/** Los accesorios de una ruta en el listado y en las tarjetas. */
export function RouteAccessoryTags({ items }: { items: RouteAccessory[] }) {
  if (!items.length) return null;
  return (
    <span className="flex flex-wrap gap-1">
      <span className="sr-only">Accesorios: </span>
      {items.map((item) => (
        <span
          key={item.id}
          className="max-w-full rounded-full border border-line-strong px-2 text-sm wrap-anywhere"
        >
          {item.modelo}
        </span>
      ))}
    </span>
  );
}

/** Los accesorios de una ruta en el detalle, con enlace a su ficha. */
export function RouteAccessoryLinks({ items }: { items: RouteAccessory[] }) {
  return (
    <section aria-label="Accesorios">
      <h2 className="font-semibold">Accesorios</h2>
      {items.length === 0 ? (
        <p className="text-sm text-muted">Esta ruta no tiene accesorios.</p>
      ) : (
        <ul className="mt-1 flex flex-wrap gap-2">
          {items.map((item) => (
            <li key={item.id} className="min-w-0 wrap-anywhere">
              <Link to={`/accesorios/${item.id}`} className="text-brand underline">
                {item.modelo}
              </Link>
              {item.automatico && <span className="text-sm text-muted"> (automático)</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
