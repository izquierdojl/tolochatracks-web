// La gráfica del panel: una cifra cada vez, con los mismos datos en una tabla
// para quien usa un lector de pantalla.
import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { type Activity, usesPace } from "../../tracks/activities.ts";
import { longDate, monthName } from "../../tracks/dates.ts";
import {
  formatDistanceShort,
  formatDuration,
  formatPaceShort,
} from "../../tracks/format.ts";
import {
  elevation,
  formatAverage,
  type Metric,
  type Period,
  speedLabel,
} from "../../tracks/overview.ts";
import type { Overview } from "../../tracks/queries.ts";
import { margin, tick, tooltipStyle } from "../tracks/chartStyles.ts";

type Part = Overview["tramos"][number];

interface Measure {
  title: string;
  /** Lo que se dibuja, en las unidades del eje; nulo es un hueco. */
  plot: (part: Part) => number | null;
  axis: (value: number) => string;
  text: (part: Part) => string;
}

const short = (value: number) => String(Math.round(value * 10) / 10).replace(".", ",");

function measure(metric: Metric, activity: Activity | undefined): Measure {
  if (metric === "rutas") {
    return {
      title: "Rutas",
      plot: (part) => part.rutas,
      axis: short,
      text: (part) => (part.rutas === 1 ? "1 ruta" : `${part.rutas} rutas`),
    };
  }
  if (metric === "tiempo") {
    return {
      title: "Tiempo activo (horas)",
      plot: (part) => part.tiempoActivoSegundos / 3600,
      axis: short,
      text: (part) => formatDuration(part.tiempoActivoSegundos),
    };
  }
  if (metric === "desnivel") {
    return {
      title: "Desnivel positivo (m)",
      plot: (part) => part.desnivelPositivoMetros,
      axis: short,
      text: (part) => elevation(part.desnivelPositivoMetros),
    };
  }
  if (metric === "media" && activity) {
    const pace = usesPace(activity);
    return {
      title: `${speedLabel(activity)} (${pace ? "min/km" : "km/h"})`,
      // Una velocidad nula no tiene ritmo que dibujar.
      plot: ({ velocidadMedia: speed }) =>
        speed === null || (pace && speed <= 0.05) ? null : pace ? 1000 / speed : speed * 3.6,
      axis: pace ? (value) => formatPaceShort(1000 / value) : short,
      text: (part) => formatAverage(activity, part.velocidadMedia),
    };
  }
  return {
    title: "Distancia (km)",
    plot: (part) => part.distanciaMetros / 1000,
    axis: short,
    text: (part) => formatDistanceShort(part.distanciaMetros),
  };
}

const INITIALS = { semana: "LMXJVSD", anual: "EFMAMJJASOND" };

function tickLabel(period: Period, date: string, index: number) {
  return period === "mes" ? String(Number(date.slice(8))) : (INITIALS[period][index] ?? "");
}

const fullLabel = (period: Period, date: string) =>
  period === "anual" ? monthName(date.slice(0, 7)) : longDate(date);

export function OverviewChart({
  data,
  metric,
  activity,
}: {
  data: Overview;
  metric: Metric;
  activity: Activity | undefined;
}) {
  const { periodo: period, tramos } = data;
  const { title, axis } = measure(metric, activity);
  const column = period === "anual" ? "Mes" : "Día";
  const description = `${title} por ${column.toLowerCase()}`;
  const inverted = metric === "media" && activity !== undefined && usesPace(activity);
  // Con los mismos datos, la gráfica no debe perder el tramo que se está recorriendo.
  const points = useMemo(() => {
    const { plot, text } = measure(metric, activity);
    return tramos.map((part) => ({ desde: part.desde, value: plot(part), text: text(part) }));
  }, [tramos, metric, activity]);

  const xAxis = (
    <XAxis
      dataKey="desde"
      tick={tick}
      tickFormatter={(date: string, index: number) => tickLabel(period, date, index)}
      // En el mes no caben todos y se omiten los que sobran.
      {...(period === "mes" ? {} : { interval: 0 })}
    />
  );
  const tooltip = (
    <Tooltip
      {...tooltipStyle}
      formatter={(_value, _name, item) => [(item.payload as (typeof points)[number]).text, ""]}
      labelFormatter={(date) => fullLabel(period, String(date))}
      cursor={{ fill: "var(--line)", stroke: "var(--line-strong)" }}
    />
  );
  const grid = <CartesianGrid vertical={false} stroke="var(--line-strong)" />;

  return (
    <>
      <p className="mt-2 mb-2 text-sm text-muted">
        {description}
        {inverted && ". Más arriba es más rápido."}
      </p>
      <ResponsiveContainer width="100%" height={240}>
        {/* Una clave por gráfica: el foco de teclado empieza por su primer tramo. */}
        {metric === "media" ? (
          <LineChart
            key={`${metric}-${period}`}
            data={points}
            margin={margin}
            aria-label={description}
          >
            {grid}
            {xAxis}
            <YAxis
              width={48}
              tick={tick}
              tickFormatter={axis}
              reversed={inverted}
              // El ritmo se escribe en segundos enteros: no se repiten etiquetas.
              allowDecimals={!inverted}
              domain={inverted ? ["auto", "auto"] : [0, "auto"]}
            />
            {tooltip}
            <Line
              dataKey="value"
              stroke="var(--route)"
              strokeWidth={2.5}
              dot={{ r: 3, fill: "var(--route)" }}
              connectNulls={false}
              isAnimationActive={false}
            />
          </LineChart>
        ) : (
          <BarChart
            key={`${metric}-${period}`}
            data={points}
            margin={margin}
            aria-label={description}
          >
            {grid}
            {xAxis}
            <YAxis width={48} tick={tick} tickFormatter={axis} allowDecimals={metric !== "rutas"} />
            {tooltip}
            <Bar dataKey="value" fill="var(--route)" isAnimationActive={false} />
          </BarChart>
        )}
      </ResponsiveContainer>
      <div className="sr-only">
        <table>
          <caption>{description}</caption>
          <thead>
            <tr>
              <th scope="col">{column}</th>
              <th scope="col">{title}</th>
            </tr>
          </thead>
          <tbody>
            {points.map((point) => (
              <tr key={point.desde}>
                <th scope="row">{fullLabel(period, point.desde)}</th>
                <td>{point.text}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
