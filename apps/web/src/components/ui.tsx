import { type ComponentProps, type ReactNode, useId } from "react";

const button = "cursor-pointer rounded-lg px-4 py-2 aria-disabled:cursor-wait";
export const primaryButton = `${button} bg-brand font-semibold text-on-brand disabled:cursor-not-allowed disabled:opacity-50`;
export const secondaryButton = `${button} border border-line-strong`;
/** Cada opción de una navegación entre vistas. */
export const viewTab =
  "rounded-md px-3 py-1.5 aria-[current=page]:bg-brand aria-[current=page]:font-semibold aria-[current=page]:text-on-brand";
export const control =
  "w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-foreground aria-invalid:border-2 aria-invalid:border-brand";

/** Etiqueta, control y error, asociados para los lectores de pantalla. */
export function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string | undefined;
  hint?: string;
  children: (props: {
    id: string;
    className: string;
    "aria-invalid": boolean;
    "aria-describedby": string | undefined;
  }) => ReactNode;
}) {
  const id = useId();
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-semibold">
        {label}
      </label>
      {children({
        id,
        className: control,
        "aria-invalid": !!error,
        "aria-describedby": describedBy || undefined,
      })}
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm font-semibold text-brand">
          {error}
        </p>
      )}
    </div>
  );
}

export function FormError({ error, children }: { error: Error | null; children?: ReactNode }) {
  if (!error) return null;
  return (
    <div role="alert" className="rounded-lg border-2 border-brand p-3">
      <p>{error.message}</p>
      {children}
    </div>
  );
}

/** Con `aria-disabled` el botón conserva el foco mientras se envía. */
export function SubmitButton({ pending, ...props }: ComponentProps<"button"> & { pending: boolean }) {
  return <button type="submit" aria-disabled={pending} className={primaryButton} {...props} />;
}

export function Loading() {
  return <p role="status">Cargando…</p>;
}

export function LoadError({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3">
      <p>{message}</p>
      <button type="button" onClick={retry} className={primaryButton}>
        Reintentar
      </button>
    </div>
  );
}
