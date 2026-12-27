import { type ReactNode, useId, useLayoutEffect, useRef } from "react";

/** `<dialog>` nativo: gestiona el foco y la tecla Escape. */
export function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  // De disposición: el cierre ocurre antes de quitarlo de la página, y así el
  // foco vuelve a donde estaba.
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      // Escape lo quita de la página en lugar de dejarlo cerrado pero presente.
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // El navegador puede cerrarlo por su cuenta. Si el aviso llega después de
      // haberse reabierto, se ignora.
      onClose={() => {
        if (!ref.current?.open) onClose();
      }}
      className="m-auto max-h-[90vh] w-[min(28rem,calc(100%-2rem))] overflow-y-auto rounded-xl border border-line-strong bg-surface-raised p-4 text-foreground backdrop:bg-surface/80"
    >
      <h2 id={titleId} className="mb-3 text-lg font-bold">
        {title}
      </h2>
      {children}
    </dialog>
  );
}
