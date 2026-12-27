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
  const written = draft.trim() ? draft : undefined;
  // La dirección ha cambiado por otra vía, como «Quitar filtros».
  if (value !== seen) {
    setSeen(value);
    if (value !== written) setDraft(value ?? "");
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
            timer.current = setTimeout(
              () => apply.current(next.trim() ? next : undefined),
              DELAY_MS,
            );
          }}
        />
      )}
    </Field>
  );
}
