"use client";

import { useId, useRef, useState, useTransition, type FormEvent } from "react";

import { createTask } from "@/app/actions/tasks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { taskTitle } from "@/lib/tasks/schema";

export const CAPTURE_SUCCESS = "Tarefa adicionada à caixa de entrada.";
export const CAPTURE_ERROR = "Não foi possível adicionar a tarefa.";

// Captura rápida (F13, SPEC-71): cria uma tarefa só com o título, sem trocar de tela.
// A tarefa fica sem lista e sem data e, por isso, na caixa de entrada de /tarefas.
export function QuickCapture() {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  // O isPending só muda depois de renderizar: a ref barra o segundo Enter na hora.
  const sending = useRef(false);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;

    const parsed = taskTitle.safeParse(title);
    if (!parsed.success) {
      setSaved(false);
      setError(parsed.error.issues[0]?.message ?? CAPTURE_ERROR);
      return;
    }

    sending.current = true;
    startTransition(async () => {
      try {
        const result = await createTask({ title: parsed.data });
        if (!result.ok) {
          setError(result.errors.title?.[0] ?? CAPTURE_ERROR);
          return;
        }
        setTitle("");
        setError(null);
        setSaved(true);
      } catch {
        setError(CAPTURE_ERROR);
      } finally {
        sending.current = false;
        inputRef.current?.focus();
      }
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="mx-auto w-full max-w-[840px] space-y-1 px-4 pt-4"
    >
      <div className="flex gap-2">
        <Input
          ref={inputRef}
          id={`${id}-title`}
          aria-label="Captura rápida"
          placeholder="Anotar uma tarefa…"
          autoComplete="off"
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
            setSaved(false);
            setError(null);
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="h-9"
        />
        <Button type="submit" disabled={isPending} className="h-9">
          Adicionar
        </Button>
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {saved ? CAPTURE_SUCCESS : ""}
      </p>
    </form>
  );
}
