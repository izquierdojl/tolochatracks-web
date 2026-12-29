import { accessoryPhotoUrl } from "../../accessories/queries.ts";

/** La foto de un accesorio o, si no hay, un hueco con texto. */
export function AccessoryPhoto({
  id,
  modelo,
  fotoEn,
  className = "size-16",
}: {
  id: number;
  modelo: string;
  fotoEn: string | null;
  className?: string;
}) {
  if (fotoEn) {
    return (
      <img
        src={accessoryPhotoUrl(id, fotoEn)}
        alt={`Foto de ${modelo}`}
        loading="lazy"
        className={`shrink-0 rounded-lg border border-line object-cover ${className}`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-lg border border-line bg-surface p-1 text-center text-xs text-muted ${className}`}
    >
      Sin foto
    </span>
  );
}
