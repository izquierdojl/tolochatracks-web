import { useEffect, useRef, useState } from "react";
import { MAX_SEARCH_LENGTH } from "../../tracks/filters.ts";
import { Field } from "../ui.tsx";

const DELAY_MS = 300;

/** Se aplica al dejar de escribir. */
export function SearchField({
  value,
  onChange,
}: {
  value: string | undefined;
  onChange: (value: string | undefined) => void;
}) {
  const [draft, setDraft] = useState(value ?? "");
  const [seen, setSeen] = useState(value);
  // Lo aplicado desde aquí que aún no se ha visto en la dirección.
  const [sent, setSent] = useState<(string | undefined)[]>([]);
  const written = draft.trim() ? draft : undefined;
  if (value !== seen) {
    setSeen(value);
    const own = sent.indexOf(value);
    // La dirección va por detrás de lo escrito: no se toca el campo.
    if (own >= 0) setSent(sent.slice(own + 1));
    else {
      // Ha cambiado por otra vía, como «Quitar filtros».
      setSent([]);
      if (value !== written) setDraft(value ?? "");
    }
  }
  const apply = useRef(onChange);
  useEffect(() => {
    apply.current = onChange;
  });
  // Solo al escribir: un cambio de fuera no se devuelve a la dirección.
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <Field label="Buscar en nombre y notas">
      {(props) => (
        <input
          {...props}
          type="search"
          maxLength={MAX_SEARCH_LENGTH}
          value={draft}
          onChange={(event) => {
            const next = event.target.value;
            setDraft(next);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => {
              const applied = next.trim() ? next : undefined;
              setSent((values) => [...values, applied]);
              apply.current(applied);
            }, DELAY_MS);
          }}
        />
      )}
    </Field>
  );
}
