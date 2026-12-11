"use client";

import { Trash2 } from "lucide-react";
import { useState, useTransition } from "react";

import { deleteCompletedTasks } from "@/app/actions/tasks";
import { Button } from "@/components/ui/button";
import { CLEAR_COMPLETED_ERROR } from "@/lib/tasks/schema";

function confirmMessage(count: number) {
  return count === 1
    ? "Excluir 1 tarefa concluída desta lista?"
    : `Excluir ${count} tarefas concluídas desta lista?`;
}

// "Limpar concluídas" de uma lista (#141): pede confirmação na própria tela, com a
// quantidade mostrada, e exclui no servidor as concluídas da lista. No sucesso, a action
// atualiza a tela e a seção "Concluídas" some.
export function ClearCompleted({
  listId,
  count,
}: {
  listId: string;
  count: number;
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      try {
        const result = await deleteCompletedTasks(listId);
        if (!result.ok) setError(CLEAR_COMPLETED_ERROR);
      } catch {
        setError(CLEAR_COMPLETED_ERROR);
      }
      setConfirming(false);
    });
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {confirming ? (
          <>
            <p className="text-sm text-muted-foreground">
              {confirmMessage(count)}
            </p>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={confirm}
              disabled={isPending}
              autoFocus
            >
              Confirmar exclusão
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConfirming(false)}
              disabled={isPending}
            >
              Cancelar
            </Button>
          </>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setError(null);
              setConfirming(true);
            }}
          >
            <Trash2 aria-hidden />
            Limpar concluídas
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-right text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
