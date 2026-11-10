"use client";

import { useId, useSyncExternalStore } from "react";

import {
  THEME_KEY,
  applyTheme,
  readThemeChoice,
  resolveTheme,
  systemPrefersDark,
  type ThemeChoice,
} from "@/lib/theme/theme";

const OPTIONS: { value: ThemeChoice; label: string }[] = [
  { value: "system", label: "Sistema" },
  { value: "light", label: "Claro" },
  { value: "dark", label: "Escuro" },
];

// A escolha guardada como fonte externa do React: muda por esta tela (notify) ou por outra
// aba (evento storage).
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function notify() {
  for (const listener of listeners) listener();
}

// No servidor e na hidratação, "Sistema"; o valor guardado vem logo depois.
const serverChoice = (): ThemeChoice => "system";

// Seção Aparência dos Ajustes (SPEC-73): a escolha do tema vale na hora, sem salvar, e fica
// no navegador deste aparelho. Com "Sistema", o script do <head> acompanha o aparelho.
export function ThemeSettings() {
  const id = useId();
  const choice = useSyncExternalStore(subscribe, readThemeChoice, serverChoice);

  function choose(value: ThemeChoice) {
    try {
      window.localStorage.setItem(THEME_KEY, value);
    } catch {
      // Sem localStorage, o tema vale só até recarregar.
    }
    applyTheme(resolveTheme(value, systemPrefersDark()));
    notify();
  }

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">Tema</legend>
      <div className="flex flex-wrap gap-4">
        {OPTIONS.map((option) => (
          <label
            key={option.value}
            htmlFor={`${id}-${option.value}`}
            className="flex min-h-11 items-center gap-2 text-sm"
          >
            <input
              id={`${id}-${option.value}`}
              type="radio"
              name={`${id}-theme`}
              value={option.value}
              checked={choice === option.value}
              onChange={() => choose(option.value)}
              // Rádio quadrado: o nativo do navegador é redondo (CA4).
              className="size-4 shrink-0 appearance-none border border-input bg-transparent bg-clip-content p-[3px] checked:border-primary checked:bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
