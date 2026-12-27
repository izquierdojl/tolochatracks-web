import { X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { addTags } from "../../tracks/tagNames.ts";
import { control, secondaryButton } from "../ui.tsx";

/**
 * Elegir etiquetas: sugiere las de la cuenta y admite nuevas. Lo escrito sin
 * confirmar (`draft`) lo conserva quien lo usa, para incluirlo al guardar.
 */
export function TagPicker({
  label,
  chosen,
  draft,
  suggestions,
  error,
  onChange,
}: {
  label: string;
  chosen: string[];
  draft: string;
  suggestions: string[];
  error?: string | undefined;
  onChange: (chosen: string[], draft: string) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [announcement, setAnnouncement] = useState("");

  function add(text: string) {
    const next = addTags(chosen, text, suggestions);
    onChange(next, "");
    const added = next.slice(chosen.length);
    if (added.length) setAnnouncement(`Añadida: ${added.join(", ")}`);
  }

  function remove(index: number) {
    const name = chosen[index]!;
    // El botón desaparece: el foco pasa al siguiente o, si no hay, al campo.
    const buttons = list.current?.querySelectorAll("button");
    (buttons?.[index + 1] ?? buttons?.[index - 1] ?? input.current)?.focus();
    onChange(
      chosen.filter((other) => other !== name),
      draft,
    );
    setAnnouncement(`Quitada: ${name}`);
  }

  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-semibold">
        {label}
      </label>
      {chosen.length > 0 && (
        <ul ref={list} aria-label={`${label}: elegidas`} className="mb-2 flex flex-wrap gap-2">
          {chosen.map((name, index) => (
            <li
              key={name}
              className="flex max-w-full items-center gap-1 rounded-full border border-line-strong py-0.5 pr-1 pl-3"
            >
              <span className="min-w-0 wrap-anywhere">{name}</span>
              <button
                type="button"
                className="cursor-pointer rounded-full p-1"
                onClick={() => remove(index)}
              >
                <X aria-hidden="true" className="size-4" />
                <span className="sr-only">Quitar {name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <input
          ref={input}
          id={id}
          className={`${control} min-w-0`}
          list={`${id}-suggestions`}
          autoComplete="off"
          value={draft}
          aria-invalid={!!error}
          aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}`}
          onChange={(event) => {
            const value = event.target.value;
            if (value.includes(",")) add(value);
            else onChange(chosen, value);
          }}
          onKeyDown={(event) => {
            // Con el campo vacío, Intro envía el formulario.
            if (event.key !== "Enter" || !draft.trim()) return;
            event.preventDefault();
            add(draft);
          }}
        />
        <button type="button" className={secondaryButton} onClick={() => add(draft)}>
          Añadir
        </button>
      </div>
      <datalist id={`${id}-suggestions`}>
        {suggestions
          .filter((name) => !chosen.includes(name))
          .map((name) => (
            <option key={name} value={name} />
          ))}
      </datalist>
      <p id={`${id}-hint`} className="mt-1 text-sm text-muted">
        Intro o una coma añaden la etiqueta escrita.
      </p>
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm font-semibold text-brand">
          {error}
        </p>
      )}
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}
