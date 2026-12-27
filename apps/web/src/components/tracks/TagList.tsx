/** Las etiquetas de una ruta, solo para leerlas. */
export function TagList({ names }: { names: string[] }) {
  if (!names.length) return null;
  return (
    <span className="flex flex-wrap gap-1">
      <span className="sr-only">Etiquetas: </span>
      {names.map((name) => (
        <span
          key={name}
          className="max-w-full rounded-full border border-line-strong px-2 text-sm wrap-anywhere"
        >
          {name}
        </span>
      ))}
    </span>
  );
}
