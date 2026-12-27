import { useEffect, useState } from "react";
import { applyTheme, DARK_QUERY, readChoice, saveChoice, type ThemeChoice } from "./theme.ts";

export function useTheme() {
  const [choice, setChoice] = useState<ThemeChoice>(readChoice);

  useEffect(() => {
    applyTheme(choice);
    if (choice !== "system") return;
    const query = window.matchMedia(DARK_QUERY);
    const onChange = () => applyTheme("system");
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, [choice]);

  const choose = (next: ThemeChoice) => {
    saveChoice(next);
    setChoice(next);
  };

  return { choice, choose };
}
