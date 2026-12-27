import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api } from "../../api/client.ts";
import { useRefresh } from "../../tracks/queries.ts";
import { routeCount } from "../../tracks/selection.ts";
import { primaryButton, secondaryButton } from "../ui.tsx";

/**
 * Anuncia lo que se ha enviado a la papelera y, si es una sola ruta, permite
 * deshacerlo. No desaparece solo, para que dé tiempo a cualquiera.
 */
export function TrashNotice({ ids, onClose }: { ids: number[]; onClose: () => void }) {
  const [message, setMessage] = useState("");
  const [undone, setUndone] = useState(false);
  const refresh = useRefresh();
  const sent =
    ids.length === 1
      ? "Ruta enviada a la papelera."
      : `${routeCount(ids.length)} enviadas a la papelera.`;

  // La región ya está en la página cuando llega el texto, y así se anuncia.
  useEffect(() => {
    const timer = setTimeout(() => setMessage(sent), 50);
    return () => clearTimeout(timer);
  }, [sent]);

  const undo = useMutation({
    mutationFn: () => api("/papelera/restaurar", { method: "POST", body: { rutas: ids } }),
    onSuccess: async () => {
      await refresh();
      setUndone(true);
      setMessage("Ruta restaurada.");
    },
  });

  return (
    <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border-2 border-brand p-3">
      <p role="status">{message}</p>
      {ids.length === 1 && !undone && (
        <button
          type="button"
          className={primaryButton}
          aria-disabled={undo.isPending}
          onClick={(event) => {
            if (undo.isPending) return;
            // El botón desaparece: el foco pasa al otro y no se pierde.
            (event.currentTarget.parentElement?.querySelector("[data-close]") as HTMLElement)
              ?.focus();
            undo.mutate();
          }}
        >
          Deshacer
        </button>
      )}
      <button type="button" data-close className={secondaryButton} onClick={onClose}>
        Cerrar aviso
      </button>
      {undo.isError && <p role="alert">{undo.error.message}</p>}
    </div>
  );
}
