import { useState } from "react";

/** Una opción entre varias, con el aspecto de botones y el manejo de unos botones de radio. */
export function Choice<Value extends string>({
  legend,
  name,
  options,
  value,
  onChange,
  disabled,
}: {
  legend: string;
  name: string;
  options: [Value, string][];
  value: Value;
  onChange: (value: Value) => void;
  /** Una opción que ahora no se puede elegir y el elemento que explica por qué. */
  disabled?: { option: Value; describedBy: string } | undefined;
}) {
  // La dirección cambia en una transición: el botón debe responder antes.
  const [state, setState] = useState({ value, shown: value });
  if (state.value !== value) setState({ value, shown: value });
  return (
    <fieldset className="flex max-w-full flex-wrap rounded-lg border border-line-strong p-0.5">
      <legend className="sr-only">{legend}</legend>
      {options.map(([option, label]) => (
        <label
          key={option}
          className="relative cursor-pointer rounded-md px-3 py-1.5 text-sm has-checked:bg-brand has-checked:font-semibold has-checked:text-on-brand has-disabled:cursor-not-allowed has-disabled:text-muted has-disabled:line-through has-focus-visible:outline-3 has-focus-visible:outline-brand has-focus-visible:outline-offset-2"
        >
          <input
            type="radio"
            name={name}
            checked={state.shown === option}
            onChange={() => {
              setState({ value, shown: option });
              onChange(option);
            }}
            disabled={disabled?.option === option}
            aria-describedby={disabled?.option === option ? disabled.describedBy : undefined}
            className="absolute inset-0 cursor-pointer opacity-0 disabled:cursor-not-allowed"
          />
          {label}
        </label>
      ))}
    </fieldset>
  );
}
