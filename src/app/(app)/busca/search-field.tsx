"use client";

import { useRef } from "react";

import { Input } from "@/components/ui/input";
import { useShortcutRequest } from "@/lib/shortcuts/use-shortcut-request";

// Campo da busca (SPEC-72). O atalho K (#133) põe o foco nele e seleciona o texto; entrar
// pela navegação não foca, para não abrir o teclado no celular.
export function SearchField({ defaultValue }: { defaultValue: string }) {
  const inputRef = useRef<HTMLInputElement>(null);

  useShortcutRequest("search-focus", () => {
    inputRef.current?.focus();
    inputRef.current?.select();
  });

  return (
    <Input
      ref={inputRef}
      type="search"
      name="q"
      aria-label="Buscar tarefas e eventos"
      defaultValue={defaultValue}
      autoComplete="off"
      className="h-9"
    />
  );
}
