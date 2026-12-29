import { ACTIVITIES, ACTIVITY_LABELS, type Activity } from "../../tracks/activities.ts";

export function ActivityChecks({
  label,
  value,
  onChange,
  error,
}: {
  label: string;
  value: Activity[];
  onChange: (activities: Activity[]) => void;
  error?: string | undefined;
}) {
  return (
    <fieldset aria-invalid={!!error} aria-describedby={error ? "actividades-error" : undefined}>
      <legend className="mb-1 font-semibold">{label}</legend>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3">
        {ACTIVITIES.map((activity) => (
          <label key={activity} className="flex cursor-pointer items-center gap-2 py-1">
            <input
              type="checkbox"
              className="size-4 shrink-0 accent-brand"
              checked={value.includes(activity)}
              onChange={(event) =>
                onChange(
                  event.target.checked
                    ? [...value, activity]
                    : value.filter((item) => item !== activity),
                )
              }
            />
            <span>{ACTIVITY_LABELS[activity]}</span>
          </label>
        ))}
      </div>
      {error && (
        <p id="actividades-error" role="alert" className="mt-1 text-sm font-semibold text-brand">
          {error}
        </p>
      )}
    </fieldset>
  );
}
