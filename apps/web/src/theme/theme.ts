export const THEME_CHOICES = ["light", "dark", "system"] as const;
export type ThemeChoice = (typeof THEME_CHOICES)[number];

export const STORAGE_KEY = "tolochatracks.tema";
export const DARK_QUERY = "(prefers-color-scheme: dark)";

/** El navegador puede impedir el acceso al almacenamiento: entonces no se recuerda. */
export function readChoice(): ThemeChoice {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return THEME_CHOICES.find((choice) => choice === stored) ?? "system";
  } catch {
    return "system";
  }
}

export function saveChoice(choice: ThemeChoice): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, choice);
  } catch {
    // La elección vale durante esta visita.
  }
}

export function applyTheme(choice: ThemeChoice): void {
  const dark = choice === "system" ? window.matchMedia(DARK_QUERY).matches : choice === "dark";
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}
