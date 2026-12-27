import { useState } from "react";
import { initials } from "../account/initials.ts";

/** La foto de la cuenta propia o, si no hay o no carga, sus iniciales. */
export function Avatar({
  name,
  savedAt,
  className,
}: {
  name: string;
  /** Cambia con cada foto, y con él la dirección de la imagen. Nulo: no hay que pedirla. */
  savedAt: string | null;
  className: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const shape = `shrink-0 rounded-full ${className}`;
  if (savedAt && savedAt !== failed) {
    return (
      // El nombre lo da el control o el texto que la acompaña.
      <img
        src={`/api/v1/cuenta/avatar?v=${encodeURIComponent(savedAt)}`}
        alt=""
        onError={() => setFailed(savedAt)}
        className={`${shape} object-cover`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      data-avatar="iniciales"
      className={`${shape} flex items-center justify-center bg-brand font-semibold text-on-brand`}
    >
      {initials(name)}
    </span>
  );
}
