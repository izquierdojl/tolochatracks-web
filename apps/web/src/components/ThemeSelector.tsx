import { Monitor, Moon, Sun } from "lucide-react";
import { THEME_CHOICES, type ThemeChoice } from "../theme/theme.ts";
import { useTheme } from "../theme/useTheme.ts";

const options: Record<ThemeChoice, { label: string; icon: typeof Sun }> = {
  light: { label: "Claro", icon: Sun },
  dark: { label: "Oscuro", icon: Moon },
  system: { label: "Sistema", icon: Monitor },
};

export function ThemeSelector() {
  const { choice, choose } = useTheme();
  return (
    <fieldset className="flex rounded-lg border border-line-strong p-0.5">
      <legend className="sr-only">Tema</legend>
      {THEME_CHOICES.map((value) => {
        const { label, icon: Icon } = options[value];
        return (
          <label
            key={value}
            title={label}
            className="relative flex cursor-pointer items-center rounded-md p-2 text-muted has-checked:bg-brand has-checked:text-on-brand has-focus-visible:outline-3 has-focus-visible:outline-brand has-focus-visible:outline-offset-2"
          >
            <input
              type="radio"
              name="tema"
              value={value}
              checked={choice === value}
              onChange={() => choose(value)}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
            <Icon aria-hidden="true" className="size-4" />
            <span className="sr-only">{label}</span>
          </label>
        );
      })}
    </fieldset>
  );
}
