import { ACTIVITY_ICONS, type Activity } from "../../tracks/activities.ts";

/** La forma del recorrido o, si no la hay, el icono de la actividad. */
export function Thumbnail({
  shape,
  activity,
  large = false,
}: {
  shape: number[] | null;
  activity: Activity;
  /** A todo el ancho, para las tarjetas. */
  large?: boolean;
}) {
  const size = large ? "aspect-[4/3] w-full" : "size-14 shrink-0";
  const box = `${size} rounded-lg border border-line bg-surface`;
  if (!shape) {
    const Icon = ACTIVITY_ICONS[activity];
    return (
      <span data-thumbnail="icono" className={`${box} flex items-center justify-center`}>
        <Icon aria-hidden="true" className={`${large ? "size-20" : "size-6"} text-brand`} />
      </span>
    );
  }
  const points: string[] = [];
  for (let i = 0; i + 1 < shape.length; i += 2) points.push(`${shape[i]},${shape[i + 1]}`);
  const dot = (position: string, className: string) => {
    const [x, y] = position.split(",");
    return <circle cx={x} cy={y} r="70" className={className} />;
  };
  return (
    <svg
      data-thumbnail="trazado"
      role="img"
      aria-label="Trazado de la ruta"
      viewBox="-120 -120 1240 1240"
      className={box}
    >
      <polyline
        points={points.join(" ")}
        fill="none"
        strokeWidth="50"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-route"
      />
      {dot(points[0]!, "fill-route-start")}
      {dot(points[points.length - 1]!, "fill-route-end")}
    </svg>
  );
}
