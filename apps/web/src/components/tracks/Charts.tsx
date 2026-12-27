// Las gráficas de la app. La muestra que se recorre, con ratón, tacto o teclado,
// se comunica a la página para señalarla en el mapa.
import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  useActiveTooltipDataPoints,
  XAxis,
  YAxis,
} from "recharts";
import type { Coordinates, Sample, Statistics } from "../../tracks/queries.ts";
import { Choice } from "./Choice.tsx";

type Metric = "distancia" | "velocidad" | "altitud" | "minutos";
type Axis = "tiempo" | "distancia";

const METRICS: [Metric, string][] = [
  ["distancia", "Distancia"],
  ["velocidad", "Velocidad"],
  ["altitud", "Altitud"],
  ["minutos", "Por minuto"],
];
const AXES: [Axis, string][] = [
  ["tiempo", "Tiempo"],
  ["distancia", "Distancia"],
];

const decimal = (value: number) => value.toFixed(1).replace(".", ",");
const whole = (value: number) => String(Math.round(value));

const VALUES: Record<Metric, { axis: (v: number) => string; text: (v: number) => string }> = {
  distancia: { axis: decimal, text: (v) => `${decimal(v)} km` },
  velocidad: { axis: whole, text: (v) => `${decimal(v)} km/h` },
  altitud: { axis: whole, text: (v) => `${whole(v)} m` },
  minutos: { axis: whole, text: (v) => `${whole(v)} m` },
};

function description(metric: Metric, axis: Axis) {
  const by = axis === "tiempo" ? "tiempo (min)" : "distancia (km)";
  if (metric === "distancia") return "Distancia acumulada (km) por tiempo (min)";
  if (metric === "velocidad") return `Velocidad (km/h) por ${by}`;
  if (metric === "altitud") return `Altitud (m) por ${by}`;
  return "Metros recorridos en cada minuto";
}

/** De metros, segundos y m/s a las unidades de la app. */
function samples(series: Statistics["series"], metric: Metric, axis: Axis): Sample[] {
  const convert = (list: Sample[], x: number, y: number) =>
    list.map((sample) => ({ ...sample, x: sample.x * x, y: sample.y * y }));
  const [km, minutes, kmh] = [1 / 1000, 1 / 60, 3.6];
  if (metric === "distancia") return convert(series.distancia, minutes, km);
  if (metric === "velocidad") {
    return axis === "tiempo"
      ? convert(series.velocidadTiempo, minutes, kmh)
      : convert(series.velocidad, km, kmh);
  }
  return axis === "tiempo"
    ? convert(series.altitudTiempo, minutes, 1)
    : convert(series.altitud, km, 1);
}

const EMPTY: Record<Metric, string> = {
  distancia: "No hay suficientes puntos para dibujar la gráfica.",
  velocidad: "No hay datos de velocidad para este eje.",
  altitud: "Esta ruta no tiene datos de altitud.",
  minutos: "No hay minutos con movimiento para dibujar.",
};

type OnPosition = (position: Coordinates | null) => void;

function ActiveSample({ onPosition }: { onPosition: OnPosition }) {
  const sample = useActiveTooltipDataPoints<Sample>()?.[0];
  const lat = sample?.lat;
  const lon = sample?.lon;
  useEffect(() => {
    onPosition(lat === undefined || lon === undefined ? null : [lat, lon]);
  }, [lat, lon, onPosition]);
  // Al cambiar de gráfica no queda ningún marcador.
  useEffect(() => () => onPosition(null), [onPosition]);
  return null;
}

const tick = { fill: "var(--muted)", fontSize: 12 };
const tooltipStyle = {
  contentStyle: {
    background: "var(--surface-raised)",
    border: "1px solid var(--line-strong)",
    borderRadius: 8,
  },
  labelStyle: { color: "var(--muted)" },
  itemStyle: { color: "var(--foreground)" },
  isAnimationActive: false,
  separator: "",
};
const margin = { top: 8, right: 8, bottom: 0, left: 0 };

export function Charts({
  statistics,
  onPosition,
}: {
  statistics: Statistics;
  onPosition: OnPosition;
}) {
  const [metric, setMetric] = useState<Metric>("distancia");
  const [axis, setAxis] = useState<Axis>("tiempo");
  const selectable = metric === "velocidad" || metric === "altitud";
  const used = selectable ? axis : "tiempo";
  const { series, porMinuto, porMinutoOmitido } = statistics;
  const data = useMemo(
    () => (metric === "minutos" ? [] : samples(series, metric, used)),
    [series, metric, used],
  );
  const value = VALUES[metric];
  const title = description(metric, used);
  const time = (v: number) => `${v < 10 ? decimal(v) : whole(v)}′`;

  function content() {
    if (metric === "minutos") {
      if (porMinutoOmitido) {
        return <p>La actividad dura demasiado para dibujarla minuto a minuto.</p>;
      }
      if (!porMinuto.length) return <p>{EMPTY.minutos}</p>;
      return (
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={porMinuto} margin={margin} aria-label={title}>
            <CartesianGrid vertical={false} stroke="var(--line-strong)" />
            <XAxis dataKey="minuto" tick={tick} tickFormatter={(v: number) => `${v}′`} />
            <YAxis width={48} tick={tick} tickFormatter={value.axis} />
            <Tooltip
              {...tooltipStyle}
              formatter={(v) => [value.text(Number(v)), ""]}
              labelFormatter={(v) => `Minuto ${String(v)}`}
              cursor={{ fill: "var(--line)" }}
            />
            <Bar dataKey="metros" fill="var(--route)" isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      );
    }
    if (data.length < 2) return <p>{EMPTY[metric]}</p>;
    return (
      <ResponsiveContainer width="100%" height={240}>
        {/* Una clave por gráfica: el foco de teclado empieza por su primera muestra. */}
        <LineChart key={`${metric}-${used}`} data={data} margin={margin} aria-label={title}>
          <CartesianGrid vertical={false} stroke="var(--line-strong)" />
          <XAxis
            dataKey="x"
            type="number"
            domain={[0, "dataMax"]}
            tick={tick}
            tickFormatter={
              used === "tiempo" ? (v: number) => (Number.isInteger(v) ? `${v}′` : time(v)) : decimal
            }
          />
          <YAxis
            width={48}
            tick={tick}
            tickFormatter={value.axis}
            domain={metric === "altitud" ? ["auto", "auto"] : [0, "auto"]}
          />
          <Tooltip
            {...tooltipStyle}
            formatter={(v) => [value.text(Number(v)), ""]}
            labelFormatter={(v) =>
              used === "tiempo" ? time(Number(v)) : `${decimal(Number(v))} km`
            }
          />
          <Line
            dataKey="y"
            stroke="var(--route)"
            strokeWidth={2.5}
            dot={false}
            isAnimationActive={false}
          />
          <ActiveSample onPosition={onPosition} />
        </LineChart>
      </ResponsiveContainer>
    );
  }

  return (
    <section aria-label="Gráficas" className="mt-6">
      <h2 className="text-lg font-semibold">Gráficas</h2>
      <div className="mt-2 flex flex-wrap gap-2">
        <Choice
          legend="Gráfica"
          name="grafica"
          options={METRICS}
          value={metric}
          onChange={setMetric}
        />
        {selectable && (
          <Choice legend="Eje" name="eje" options={AXES} value={axis} onChange={setAxis} />
        )}
      </div>
      <p className="mt-2 mb-2 text-sm text-muted">{title}</p>
      {content()}
    </section>
  );
}
