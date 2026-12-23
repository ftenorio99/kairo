"use client";

import { cn } from "cn";
import { X } from "lucide-react";
import { useId, useRef, useState, useTransition, type FormEvent } from "react";

import {
  addChecklistItem,
  deleteChecklistItem,
  setChecklistItemDone,
} from "@/app/actions/tasks";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ActionResult, ChecklistItem } from "@/lib/tasks/types";

import { SAVE_ERROR } from "./task-form";

// Seção "Checklist" do painel "Editar tarefa" (#180). Cada ação é gravada na hora, e a lista
// vem das props, atualizadas pelo refresh() da action. Tem o próprio <form>, fora do da
// tarefa: o Enter em "Novo item" só adiciona o item.
export function TaskChecklist({
  taskId,
  items,
}: {
  taskId: string;
  items: ChecklistItem[];
}) {
  const id = useId();
  const [text, setText] = useState("");
  const [textError, setTextError] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  function run(
    action: () => Promise<ActionResult<ChecklistItem[]>>,
    onSuccess?: () => void,
  ) {
    setTextError(null);
    setFailure(null);
    startTransition(async () => {
      try {
        const result = await action();
        if (result.ok) onSuccess?.();
        else if (result.errors.text) setTextError(result.errors.text[0]);
        else setFailure(Object.values(result.errors)[0]?.[0] ?? SAVE_ERROR);
      } catch {
        setFailure(SAVE_ERROR);
      }
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Um segundo Enter durante o envio criaria o item duas vezes.
    if (isPending) return;
    inputRef.current?.focus();
    run(
      () => addChecklistItem({ taskId, text }),
      () => setText(""),
    );
  }

  return (
    <section
      aria-labelledby={`${id}-title`}
      className="space-y-3 border-t pt-4"
    >
      <h3 id={`${id}-title`} className="font-bold">
        Checklist
      </h3>
      {items.length > 0 && (
        <ul className="space-y-1">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-3">
              <Checkbox
                checked={item.done}
                onCheckedChange={(done) =>
                  run(() => setChecklistItemDone({ id: item.id, done }))
                }
                disabled={isPending}
                aria-label={`${item.done ? "Desmarcar" : "Marcar"} ${item.text}`}
              />
              <span
                className={cn(
                  "min-w-0 flex-1 text-sm wrap-anywhere",
                  item.done && "line-through opacity-45",
                )}
              >
                {item.text}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Excluir item ${item.text}`}
                title="Excluir item"
                onClick={() => run(() => deleteChecklistItem(item.id))}
                disabled={isPending}
              >
                <X aria-hidden="true" className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={handleSubmit} className="space-y-1" noValidate>
        <Label htmlFor={`${id}-text`}>Novo item</Label>
        <div className="flex gap-2">
          <Input
            ref={inputRef}
            id={`${id}-text`}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setTextError(null);
            }}
            autoComplete="off"
            // Só de leitura (e não desabilitado) durante o envio, para o foco ficar.
            readOnly={isPending}
            aria-invalid={textError ? true : undefined}
            aria-describedby={textError ? `${id}-text-error` : undefined}
          />
          <Button type="submit" variant="outline" disabled={isPending}>
            Adicionar
          </Button>
        </div>
        {textError && (
          <p id={`${id}-text-error`} className="text-sm text-destructive">
            {textError}
          </p>
        )}
      </form>
      {failure && (
        <p role="alert" className="text-sm text-destructive">
          {failure}
        </p>
      )}
    </section>
  );
}
