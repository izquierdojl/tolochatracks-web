import type { Accessory } from "../../accessories/queries.ts";
import { formatCost } from "../../accessories/price.ts";
import { longDate } from "../../tracks/dates.ts";
import { formatDistance, formatDuration } from "../../tracks/format.ts";

function usageFigures(adquirido: string, usage: Accessory["uso"]): [string, string][] {
  return [
    ["Adquirido", longDate(adquirido)],
    ["Salidas", String(usage.salidas)],
    ["Kilómetros", formatDistance(usage.distanciaMetros)],
    ["Tiempo activo", formatDuration(usage.tiempoActivoSegundos)],
    ["Coste por salida", formatCost(usage.costePorSalidaCentimos)],
    ["Coste por kilómetro", formatCost(usage.costePorKmCentimos)],
  ];
}

export function AccessoryUsageFigures({
  adquirido,
  usage,
  label = "Cifras de uso",
}: {
  adquirido: string;
  usage: Accessory["uso"];
  label?: string;
}) {
  return (
    <dl aria-label={label} className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
      {usageFigures(adquirido, usage).map(([term, value]) => (
        <div key={term} className="min-w-0">
          <dt className="text-muted">{term}</dt>
          <dd className="font-semibold wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
