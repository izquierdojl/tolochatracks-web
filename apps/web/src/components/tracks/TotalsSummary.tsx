import { formatDistanceShort, formatDuration, formatElevation } from "../../tracks/format.ts";
import type { Totals } from "../../tracks/queries.ts";

export function TotalsSummary({ totals, label }: { totals: Totals; label: string }) {
  const values = [
    ["Rutas", String(totals.rutas)],
    ["Distancia", formatDistanceShort(totals.distanciaMetros)],
    ["Tiempo", formatDuration(totals.tiempoActivoSegundos)],
    ["Desnivel positivo", formatElevation(totals.desnivelPositivoMetros)],
  ];
  return (
    <dl
      aria-label={label}
      className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-line bg-surface-raised p-4 sm:grid-cols-4"
    >
      {values.map(([term, value]) => (
        <div key={term}>
          <dt className="text-sm text-muted">{term}</dt>
          <dd className="text-lg font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
