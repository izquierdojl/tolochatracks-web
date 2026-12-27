import { Link } from "react-router-dom";
import { ACTIVITY_LABELS } from "../../tracks/activities.ts";
import { formatDateTime, formatDistance, formatDuration, formatElevation } from "../../tracks/format.ts";
import type { Records } from "../../tracks/queries.ts";

const RECORDS = [
  ["distancia", "Distancia", formatDistance],
  ["tiempoActivo", "Tiempo activo", formatDuration],
  ["desnivelPositivo", "Desnivel positivo", formatElevation],
] as const;

const block = "block h-full rounded-xl border border-line bg-surface-raised p-4";

export function RecordList({ records, timeZone }: { records: Records; timeZone: string }) {
  return (
    <ul className="mt-2 grid gap-3 sm:grid-cols-3">
      {RECORDS.map(([key, label, format]) => {
        const record = records[key];
        if (!record) {
          return (
            <li key={key}>
              <div className={block}>
                <p className="text-sm text-muted">{label}</p>
                <p className="text-lg font-semibold">—</p>
              </div>
            </li>
          );
        }
        const { id, nombre, actividad, inicio } = record.ruta;
        return (
          <li key={key} className="min-w-0">
            <Link to={`/rutas/${id}`} className={`${block} wrap-anywhere hover:border-brand`}>
              <span className="block text-sm text-muted">{label}</span>
              <span className="block text-lg font-semibold">{format(record.valor)}</span>
              <span className="block">{nombre ?? ACTIVITY_LABELS[actividad]}</span>
              <span className="block text-sm text-muted">
                {formatDateTime(inicio, timeZone)}
                {/* Sin nombre, la actividad ya está arriba. */}
                {nombre && ` · ${ACTIVITY_LABELS[actividad]}`}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
