"use client";

import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useShortcutRequest } from "@/lib/shortcuts/use-shortcut-request";

// Campo da busca (SPEC-72). O atalho K (#133) põe o foco nele e seleciona o texto; entrar
// pela navegação não foca, para não abrir o teclado no celular. Com texto, o botão
// "Limpar busca" (#162) esvazia o campo e tira os resultados.
export function SearchField({ defaultValue }: { defaultValue: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [field, setField] = useState({
    urlValue: defaultValue,
    text: defaultValue,
    clearing: false,
  });

  // O campo não é remontado quando o ?q= muda, para não perder o foco ao limpar, então o
  // texto novo da URL entra aqui. A exceção é a mudança causada pelo próprio botão: o que
  // foi digitado enquanto a tela atualizava fica.
  if (field.urlValue !== defaultValue) {
    const keepTyped = field.clearing && defaultValue === "";
    setField({
      urlValue: defaultValue,
      text: keepTyped ? field.text : defaultValue,
      clearing: false,
    });
  }

  useShortcutRequest("search-focus", () => {
    inputRef.current?.focus();
    inputRef.current?.select();
  });

  function handleClear() {
    const hasQuery = new URLSearchParams(window.location.search).has("q");
    setField((current) => ({ ...current, text: "", clearing: hasQuery }));
    // Focar já no toque mantém o teclado do celular aberto.
    inputRef.current?.focus();
    if (hasQuery) router.push("/busca");
  }

  return (
    <div className="relative min-w-0 flex-1">
      <Input
        ref={inputRef}
        type="search"
        name="q"
        aria-label="Buscar tarefas e eventos"
        value={field.text}
        onChange={(event) => {
          const text = event.target.value;
          setField((current) => ({ ...current, text }));
        }}
        autoComplete="off"
        // O "x" nativo do type="search" fica escondido, para sobrar um só.
        className="h-9 pr-9 [&::-webkit-search-cancel-button]:appearance-none"
      />
      {field.text !== "" && (
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          aria-label="Limpar busca"
          title="Limpar busca"
          className="absolute top-0 right-0"
          onClick={handleClear}
        >
          <X aria-hidden />
        </Button>
      )}
    </div>
  );
}
