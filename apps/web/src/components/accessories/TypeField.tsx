import { useId, useState } from "react";
import { Field } from "../ui.tsx";

/** Sugerencias de los tipos propios; se eligen con las flechas e Intro. */
export function TypeField({
  value,
  suggestions,
  error,
  onChange,
}: {
  value: string;
  suggestions: string[];
  error?: string | undefined;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const query = value.trim().toLocaleLowerCase("es");
  const matches = query
    ? suggestions
        .filter((name) => {
          const lower = name.toLocaleLowerCase("es");
          return lower.includes(query) && lower !== query;
        })
        .slice(0, 8)
    : [];
  const shown = open && matches.length > 0;

  function choose(name: string) {
    onChange(name);
    setOpen(false);
    setActive(-1);
  }

  return (
    <Field label="Tipo" error={error} hint="Opcional. Si no existe, se crea al guardar.">
      {(props) => (
        <div className="relative">
          <input
            {...props}
            value={value}
            role="combobox"
            aria-expanded={shown}
            aria-autocomplete="list"
            aria-controls={`${id}-list`}
            aria-activedescendant={
              shown && active >= 0 ? `${id}-option-${active}` : undefined
            }
            autoComplete="off"
            onChange={(event) => {
              onChange(event.target.value);
              setOpen(true);
              setActive(-1);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                if (!shown) {
                  setOpen(true);
                  setActive(matches.length ? 0 : -1);
                } else {
                  setActive((current) => (current + 1) % matches.length);
                }
              } else if (event.key === "ArrowUp" && shown) {
                event.preventDefault();
                setActive((current) =>
                  current <= 0 ? matches.length - 1 : current - 1,
                );
              } else if (event.key === "Enter" && shown && active >= 0) {
                event.preventDefault();
                choose(matches[active]!);
              } else if (event.key === "Escape") {
                setOpen(false);
                setActive(-1);
              }
            }}
          />
          {shown && (
            <ul
              id={`${id}-list`}
              role="listbox"
              aria-label="Tipos sugeridos"
              className="absolute z-10 mt-1 w-full rounded-lg border border-line-strong bg-surface-raised p-1 shadow"
            >
              {matches.map((name, index) => (
                <li
                  key={name}
                  id={`${id}-option-${index}`}
                  role="option"
                  aria-selected={index === active}
                  className={`cursor-pointer rounded px-2 py-1 wrap-anywhere ${
                    index === active ? "bg-brand text-on-brand" : ""
                  }`}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    choose(name);
                  }}
                  onMouseEnter={() => setActive(index)}
                >
                  {name}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Field>
  );
}
