import { X } from "lucide-react";
import { useState } from "react";
import type { CountedTag } from "../../tracks/queries.ts";
import { secondaryButton } from "../ui.tsx";

/** Las etiquetas por las que se filtra: la ruta debe tenerlas todas. */
export function TagFilter({
  tags,
  chosen,
  onChange,
}: {
  tags: CountedTag[];
  chosen: number[];
  onChange: (chosen: number[]) => void;
}) {
  // La dirección cambia en una transición: la casilla debe responder antes.
  const applied = chosen.join();
  const [state, setState] = useState({ applied, shown: chosen });
  if (state.applied !== applied) setState({ applied, shown: chosen });
  const { shown } = state;
  const change = (next: number[]) => {
    setState({ applied, shown: next });
    onChange(next);
  };

  if (!tags.length) return null;
  const selected = tags.filter((tag) => shown.includes(tag.id));
  const without = (id: number) => shown.filter((other) => other !== id);

  return (
    <div className="flex w-full flex-wrap items-start gap-2">
      <details className="w-full sm:w-64">
        <summary className={`${secondaryButton} list-item`}>
          Etiquetas{selected.length > 0 && ` (${selected.length})`}
        </summary>
        <fieldset className="mt-1 max-h-64 overflow-y-auto rounded-lg border border-line-strong bg-surface-raised p-2">
          <legend className="sr-only">Filtrar por etiquetas</legend>
          {tags.map((tag) => (
            <label key={tag.id} className="flex items-center gap-2 py-1 wrap-anywhere">
              <input
                type="checkbox"
                className="size-4 shrink-0 accent-brand"
                checked={shown.includes(tag.id)}
                onChange={(event) =>
                  change(event.target.checked ? [...shown, tag.id] : without(tag.id))
                }
              />
              <span className="min-w-0">{tag.nombre}</span>
            </label>
          ))}
        </fieldset>
      </details>
      {selected.map((tag) => (
        <button
          key={tag.id}
          type="button"
          className="flex max-w-full cursor-pointer items-center gap-1 rounded-full border border-line-strong px-3 py-1.5"
          onClick={(event) => {
            // El botón desaparece: el foco pasa al desplegable.
            event.currentTarget.parentElement?.querySelector("summary")?.focus();
            change(without(tag.id));
          }}
        >
          <span className="sr-only">Quitar filtro </span>
          <span className="min-w-0 wrap-anywhere">{tag.nombre}</span>
          <X aria-hidden="true" className="size-4 shrink-0" />
        </button>
      ))}
    </div>
  );
}
