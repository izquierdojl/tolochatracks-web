import { type ClipboardEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  PASTE_NO_IMAGE,
  pastedImage,
  preparePhoto,
} from "../../accessories/photo.ts";
import { type Accessory, accessoryPhotoUrl } from "../../accessories/queries.ts";
import { api } from "../../api/client.ts";
import { secondaryButton } from "../ui.tsx";

/** La foto del accesorio: se elige o se pega, y se prepara antes de enviarla. */
export function PhotoEditor({
  accessoryId,
  modelo,
  fotoEn,
  pending,
  onPending,
  onUpdated,
}: {
  accessoryId?: number;
  modelo: string;
  fotoEn: string | null;
  /** En un accesorio nuevo, la foto preparada que se subirá al guardarlo. */
  pending: Blob | null;
  onPending: (blob: Blob | null) => void;
  /** Tras subir o quitar la foto de un accesorio ya guardado. */
  onUpdated?: (updated?: Accessory) => void | Promise<void>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [canPaste] = useState(
    () =>
      typeof navigator !== "undefined" &&
      !!navigator.clipboard &&
      typeof navigator.clipboard.read === "function",
  );
  const preview = useMemo(
    () => (pending ? URL.createObjectURL(pending) : null),
    [pending],
  );

  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  async function handleFile(file: File) {
    setError(null);
    setStatus("");
    setBusy(true);
    try {
      const blob = await preparePhoto(file);
      if (accessoryId === undefined) {
        onPending(blob);
        setStatus("Foto preparada: se guardará al crear el accesorio.");
        return;
      }
      const updated = await api<Accessory>(`/accesorios/${accessoryId}/foto`, {
        method: "PUT",
        body: blob,
      });
      await onUpdated?.(updated);
      setStatus("Foto guardada.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se ha podido guardar la foto.");
    } finally {
      setBusy(false);
    }
  }

  async function removePhoto() {
    if (accessoryId === undefined) return;
    setError(null);
    setStatus("");
    setBusy(true);
    try {
      await api(`/accesorios/${accessoryId}/foto`, { method: "DELETE" });
      await onUpdated?.();
      setStatus("Foto quitada.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se ha podido quitar la foto.");
    } finally {
      setBusy(false);
    }
  }

  async function pasteFromClipboard() {
    setError(null);
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = item.types.find((value) => value.startsWith("image/"));
        if (!type) continue;
        const blob = await item.getType(type);
        await handleFile(new File([blob], "portapapeles", { type }));
        return;
      }
      setError(PASTE_NO_IMAGE);
    } catch {
      setError("No se ha podido leer el portapapeles.");
    }
  }

  function onPaste(event: ClipboardEvent<HTMLElement>) {
    const target = event.target as HTMLElement | null;
    if (target?.closest("input, textarea")) return;
    event.preventDefault();
    const image = pastedImage(event.clipboardData);
    if (!image) {
      setError(PASTE_NO_IMAGE);
      return;
    }
    void handleFile(image);
  }

  const model = modelo.trim();
  return (
    <section
      aria-label="Foto"
      onPaste={onPaste}
      tabIndex={-1}
      className="space-y-2 rounded-xl border border-line bg-surface-raised p-3"
    >
      <p className="font-semibold">Foto</p>
      <div className="flex flex-wrap items-start gap-3">
        {preview ? (
          <img
            src={preview}
            alt="Foto preparada del accesorio"
            className="size-24 shrink-0 rounded-lg border border-line object-cover"
          />
        ) : accessoryId !== undefined && fotoEn ? (
          <img
            src={accessoryPhotoUrl(accessoryId, fotoEn)}
            alt={`Foto de ${modelo}`}
            loading="lazy"
            className="size-24 shrink-0 rounded-lg border border-line object-cover"
          />
        ) : (
          <span
            aria-hidden="true"
            className="flex size-24 shrink-0 items-center justify-center rounded-lg border border-line bg-surface p-2 text-center text-xs text-muted"
          >
            Sin foto
          </span>
        )}
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={secondaryButton}
              aria-disabled={busy}
              onClick={() => !busy && input.current?.click()}
            >
              Elegir foto
            </button>
            {canPaste && (
              <button
                type="button"
                className={secondaryButton}
                aria-disabled={busy}
                onClick={() => !busy && void pasteFromClipboard()}
              >
                Pegar
              </button>
            )}
            {accessoryId !== undefined && fotoEn && (
              <button
                type="button"
                className={secondaryButton}
                aria-disabled={busy}
                onClick={() => !busy && void removePhoto()}
              >
                Quitar foto
              </button>
            )}
            <input
              ref={input}
              type="file"
              accept="image/*"
              aria-label="Archivo de foto"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void handleFile(file);
              }}
            />
          </div>
          <p className="text-sm text-muted">
            Se reduce a 1.024 píxeles de lado mayor y se quitan los datos ocultos. También puedes
            pegarla aquí con Ctrl+V.
          </p>
          {model && (
            <>
              <a
                href={`https://duckduckgo.com/?iax=images&ia=images&q=${encodeURIComponent(model)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block text-brand underline"
              >
                Buscar imágenes
              </a>
              <p className="text-sm text-muted wrap-anywhere">
                Se abrirá una búsqueda de imágenes en DuckDuckGo con «{model}». Solo se envía ese
                texto si pulsas el enlace.
              </p>
            </>
          )}
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm font-semibold text-brand">
          {error}
        </p>
      )}
      <p role="status" className="text-sm">
        {status}
      </p>
    </section>
  );
}
