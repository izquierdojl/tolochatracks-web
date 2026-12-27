/** Una opción entre varias, con el aspecto de botones y el manejo de unos botones de radio. */
export function Choice<Value extends string>({
  legend,
  name,
  options,
  value,
  onChange,
}: {
  legend: string;
  name: string;
  options: [Value, string][];
  value: Value;
  onChange: (value: Value) => void;
}) {
  return (
    <fieldset className="flex max-w-full flex-wrap rounded-lg border border-line-strong p-0.5">
      <legend className="sr-only">{legend}</legend>
      {options.map(([option, label]) => (
        <label
          key={option}
          className="relative cursor-pointer rounded-md px-3 py-1.5 text-sm has-checked:bg-brand has-checked:font-semibold has-checked:text-on-brand has-focus-visible:outline-3 has-focus-visible:outline-brand has-focus-visible:outline-offset-2"
        >
          <input
            type="radio"
            name={name}
            checked={value === option}
            onChange={() => onChange(option)}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
          {label}
        </label>
      ))}
    </fieldset>
  );
}
