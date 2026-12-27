// El reparto del periodo por actividad. Una lista y no una tabla, que no cabe
// en un móvil.
import { ACTIVITY_ICONS, ACTIVITY_LABELS, type Activity } from "../../tracks/activities.ts";
import {
  distribution,
  formatFigures,
  formatShare,
  type Metric,
  missingAltitude,
  shareMetric,
} from "../../tracks/overview.ts";
import type { Overview } from "../../tracks/queries.ts";

const OF = {
  rutas: "de las rutas",
  distancia: "de la distancia",
  tiempo: "del tiempo activo",
  desnivel: "del desnivel positivo",
};

export function Distribution({
  activities,
  metric,
  chosen,
}: {
  activities: Overview["actividades"];
  metric: Metric;
  chosen: Activity | undefined;
}) {
  return (
    <section aria-label="Reparto por actividad" className="mt-8">
      <h2 className="text-lg font-semibold">Reparto por actividad</h2>
      <p className="text-sm text-muted">Porcentajes {OF[shareMetric(metric)]}.</p>
      <ul className="mt-2 space-y-3">
        {distribution(activities, metric).map((item) => {
          const Icon = ACTIVITY_ICONS[item.actividad];
          const picked = item.actividad === chosen;
          const missing = missingAltitude(item);
          return (
            <li
              key={item.actividad}
              aria-current={picked ? "true" : undefined}
              className={`rounded-xl border bg-surface-raised p-4 ${picked ? "border-2 border-brand" : "border-line"}`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <Icon aria-hidden="true" className="size-5 text-brand" />
                <h3 className="font-semibold">{ACTIVITY_LABELS[item.actividad]}</h3>
                {picked && (
                  <span className="rounded-full border border-brand px-2 text-sm text-brand">
                    Elegida
                  </span>
                )}
                <span className="ml-auto font-semibold">{formatShare(item.share)}</span>
              </div>
              <div aria-hidden="true" className="mt-2 h-2 rounded-full bg-line">
                <div
                  className="h-full rounded-full bg-route"
                  style={{ width: `${item.share ?? 0}%` }}
                />
              </div>
              <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
                {formatFigures(item, item.actividad).map(([term, value]) => (
                  <div key={term}>
                    <dt className="text-sm text-muted">{term}</dt>
                    <dd className="font-semibold">{value}</dd>
                  </div>
                ))}
              </dl>
              {missing && <p className="mt-1 text-sm text-muted">{missing}</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
