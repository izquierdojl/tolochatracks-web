import { Link } from "react-router-dom";
import { activityNames } from "../../accessories/labels.ts";
import type { Accessory } from "../../accessories/queries.ts";
import { longDate } from "../../tracks/dates.ts";
import { AccessoryPhoto } from "./AccessoryPhoto.tsx";
import { AccessoryUsageFigures } from "./AccessoryUsage.tsx";

export function AccessoryCard({ accessory }: { accessory: Accessory }) {
  return (
    <li className="flex min-w-0 flex-wrap items-start gap-3 rounded-xl border border-line bg-surface-raised p-3 sm:flex-nowrap">
      <AccessoryPhoto
        id={accessory.id}
        modelo={accessory.modelo}
        fotoEn={accessory.fotoEn}
        className="size-20"
      />
      <div className="min-w-0 flex-1 space-y-2">
        <div>
          <Link
            to={`/accesorios/${accessory.id}`}
            className="font-semibold text-brand underline wrap-anywhere"
          >
            {accessory.modelo}
          </Link>
          {accessory.retirado !== null && (
            <span className="ml-2 text-sm font-semibold">Retirado</span>
          )}
          <p className="text-sm text-muted wrap-anywhere">
            {accessory.tipo?.nombre ?? "Sin tipo"} · Por defecto:{" "}
            {activityNames(accessory.actividades)}
          </p>
          {accessory.retirado !== null && (
            <p className="text-sm text-muted">Retirado desde el {longDate(accessory.retirado)}</p>
          )}
        </div>
        <AccessoryUsageFigures adquirido={accessory.adquirido} usage={accessory.uso} />
      </div>
    </li>
  );
}
