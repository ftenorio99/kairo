// Tema claro e escuro (F16, SPEC-73). A escolha fica no navegador, por aparelho, e
// "Sistema" segue o prefers-color-scheme. O script do <head> (theme-script.ts) repete a
// regra do resolveTheme em JavaScript puro, porque roda antes do React.

export const THEME_KEY = "kairo-theme";

export const THEME_CHOICES = ["system", "light", "dark"] as const;

export type ThemeChoice = (typeof THEME_CHOICES)[number];
export type Theme = "light" | "dark";

export const DARK_QUERY = "(prefers-color-scheme: dark)";

// Valor ausente ou inválido vale como "Sistema".
export function parseThemeChoice(value: unknown): ThemeChoice {
  return THEME_CHOICES.includes(value as ThemeChoice)
    ? (value as ThemeChoice)
    : "system";
}

export function resolveTheme(stored: unknown, systemDark: boolean): Theme {
  const choice = parseThemeChoice(stored);
  if (choice === "system") return systemDark ? "dark" : "light";
  return choice;
}

// O tema escuro é a classe dark no <html>, com color-scheme dark (controles nativos).
export function applyTheme(theme: Theme, root = document.documentElement) {
  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;
}

// O localStorage pode não existir ou lançar (modo privado, bloqueado): vale "Sistema".
export function readThemeChoice(): ThemeChoice {
  try {
    return parseThemeChoice(window.localStorage.getItem(THEME_KEY));
  } catch {
    return "system";
  }
}

export function systemPrefersDark(): boolean {
  return window.matchMedia?.(DARK_QUERY).matches ?? false;
}
