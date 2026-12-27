import { useMutation } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { apiFile } from "../../api/client.ts";
import { primaryButton, secondaryButton } from "../ui.tsx";

const FORMATS = [
  ["gpx", "GPX"],
  ["json", "JSON"],
  ["original", "Original"],
] as const;
type Format = (typeof FORMATS)[number][0];

/** El navegador guarda el archivo sin salir de la página. */
function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  // Algunos navegadores todavía no lo han leído al volver de `click`.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function Downloads({
  id,
  origin,
  personal,
}: {
  id: string;
  origin: "json" | "gpx" | undefined;
  /** La ruta tiene notas o etiquetas. */
  personal: boolean;
}) {
  const download = useMutation({
    mutationFn: (format: Format) => apiFile(`/rutas/${id}/${format}`),
    // El archivo lleva la ruta entera: no se conserva en memoria.
    gcTime: 0,
    onSuccess: ({ blob, name }) => save(blob, name),
  });
  const start = (format: Format) => {
    if (!download.isPending) download.mutate(format);
  };
  const failed = download.isError ? download.variables : undefined;

  return (
    <section aria-label="Descargas" className="mt-4">
      <div className="flex flex-wrap items-center gap-2">
        {FORMATS.map(([format, label]) => (
          <button
            key={format}
            type="button"
            className={secondaryButton}
            aria-disabled={download.isPending}
            onClick={() => start(format)}
          >
            <Download aria-hidden="true" className="mr-1 inline size-4" />
            <span className="sr-only">Descargar </span>
            {label}
          </button>
        ))}
        {download.isPending && <p role="status">Preparando la descarga…</p>}
      </div>
      {personal && (
        <p className="mt-2 text-sm text-muted">
          El GPX y el JSON incluyen las notas y las etiquetas de la ruta.
        </p>
      )}
      {origin === "gpx" && (
        <p className="mt-2 text-sm text-muted">
          El original es un GPX e incluye todas las rutas que tuviera ese archivo.
        </p>
      )}
      {failed && (
        <div role="alert" className="mt-2 flex flex-wrap items-center gap-3">
          <p>No se ha podido descargar: {download.error?.message}</p>
          <button type="button" className={primaryButton} onClick={() => start(failed)}>
            Reintentar
          </button>
        </div>
      )}
    </section>
  );
}
