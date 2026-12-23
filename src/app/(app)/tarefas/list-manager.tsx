"use client";

import { Archive, ArchiveRestore, Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent } from "react";

import {
  archiveList,
  countListTasks,
  createList,
  deleteList,
  renameList,
  unarchiveList,
} from "@/app/actions/lists";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet } from "@/components/ui/sheet";
import type { TaskList } from "@/lib/lists/types";
import type { ActionResult } from "@/lib/tasks/types";

import { listHref } from "./list-filter";
import { SAVE_ERROR } from "./task-form";

type ListManagerProps = {
  lists: TaskList[];
  // Lista do filtro ativo: se ela for excluída ou arquivada, a tela volta para "Todas".
  activeListId?: string | null;
};

function firstError(errors: Record<string, string[]>) {
  return Object.values(errors)[0]?.[0] ?? SAVE_ERROR;
}

export function orphanMessage(total: number) {
  if (total === 0) return "Nenhuma tarefa vai ficar sem lista.";
  if (total === 1) return "1 tarefa vai ficar sem lista.";
  return `${total} tarefas vão ficar sem lista.`;
}

// Nome de lista com erro embaixo do campo, usado na criação e na renomeação.
function NameField({
  label,
  value,
  onChange,
  error,
  readOnly,
  autoFocus,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  readOnly: boolean;
  autoFocus?: boolean;
}) {
  const id = useId();
  return (
    <div className="min-w-0 flex-1 space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete="off"
        readOnly={readOnly}
        autoFocus={autoFocus}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function NewListForm() {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      try {
        const result = await createList({ name });
        if (!result.ok) {
          setError(firstError(result.errors));
          return;
        }
        setName("");
      } catch {
        setError(SAVE_ERROR);
      }
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-wrap items-start gap-2"
      noValidate
    >
      <NameField
        label="Nova lista"
        value={name}
        onChange={(value) => {
          setName(value);
          setError(null);
        }}
        error={error ?? undefined}
        readOnly={isPending}
      />
      <Button type="submit" className="mt-6" disabled={isPending}>
        Criar lista
      </Button>
    </form>
  );
}

type Mode = "view" | "rename" | "confirm-delete";

function ListRow({
  list,
  activeListId,
  archived = false,
}: {
  list: TaskList;
  activeListId?: string | null;
  archived?: boolean;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("view");
  const [name, setName] = useState(list.name);
  const [orphans, setOrphans] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function run<T>(
    action: () => Promise<ActionResult<T>>,
    onSuccess: (data: T) => void,
  ) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await action();
        if (result.ok) onSuccess(result.data);
        else setError(firstError(result.errors));
      } catch {
        setError(SAVE_ERROR);
      }
    });
  }

  function handleRename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    run(
      () => renameList({ id: list.id, name }),
      () => setMode("view"),
    );
  }

  // A contagem vem antes da confirmação, para o aviso dizer quantas tarefas ficam sem lista.
  function askDelete() {
    run(
      () => countListTasks(list.id),
      (total) => {
        setOrphans(total);
        setMode("confirm-delete");
      },
    );
  }

  // Arquivar a lista do filtro ativo leva a tela de volta para "Todas", como ao excluir.
  function handleArchive() {
    run(
      () => archiveList(list.id),
      () => {
        if (activeListId === list.id) router.push(listHref());
      },
    );
  }

  function handleUnarchive() {
    run(
      () => unarchiveList(list.id),
      () => {},
    );
  }

  function confirmDelete() {
    run(
      () => deleteList(list.id),
      () => {
        if (activeListId === list.id) router.push(listHref());
      },
    );
  }

  if (mode === "rename") {
    return (
      <li className="border bg-card p-3">
        <form
          onSubmit={handleRename}
          className="flex flex-wrap items-start gap-2"
          noValidate
        >
          <NameField
            label="Nome da lista"
            value={name}
            onChange={(value) => {
              setName(value);
              setError(null);
            }}
            error={error ?? undefined}
            readOnly={isPending}
            autoFocus
          />
          <div className="mt-6 flex flex-wrap gap-2">
            <Button type="submit" disabled={isPending}>
              Salvar
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setName(list.name);
                setError(null);
                setMode("view");
              }}
              disabled={isPending}
            >
              Cancelar
            </Button>
          </div>
        </form>
      </li>
    );
  }

  return (
    <li className="space-y-2 border bg-card p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 wrap-anywhere">{list.name}</p>
        <div className="flex flex-wrap justify-end gap-2">
          {mode === "confirm-delete" ? (
            <>
              <Button
                variant="destructive"
                size="sm"
                onClick={confirmDelete}
                disabled={isPending}
                autoFocus
              >
                Confirmar exclusão
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setMode("view")}
                disabled={isPending}
              >
                Cancelar
              </Button>
            </>
          ) : (
            <>
              {archived ? (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Desarquivar"
                  title="Desarquivar"
                  onClick={handleUnarchive}
                  disabled={isPending}
                >
                  <ArchiveRestore aria-hidden="true" className="size-4" />
                </Button>
              ) : (
                <>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Renomear"
                    title="Renomear"
                    onClick={() => {
                      setError(null);
                      setName(list.name);
                      setMode("rename");
                    }}
                    disabled={isPending}
                  >
                    <Pencil aria-hidden="true" className="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Arquivar"
                    title="Arquivar"
                    onClick={handleArchive}
                    disabled={isPending}
                  >
                    <Archive aria-hidden="true" className="size-4" />
                  </Button>
                </>
              )}
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Excluir"
                title="Excluir"
                onClick={askDelete}
                disabled={isPending}
              >
                <Trash2 aria-hidden="true" className="size-4" />
              </Button>
            </>
          )}
        </div>
      </div>
      {mode === "confirm-delete" && (
        <p className="text-sm text-muted-foreground">
          {orphanMessage(orphans)}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </li>
  );
}

// Criar, renomear e excluir listas (F11, SPEC-113): botão discreto que abre no painel.
export function ListManager({ lists, activeListId }: ListManagerProps) {
  const [open, setOpen] = useState(false);
  const active = lists.filter((list) => !list.archivedAt);
  const archived = lists
    .filter((list) => list.archivedAt)
    .sort((a, b) =>
      a.name.toLowerCase().localeCompare(b.name.toLowerCase(), "pt-BR"),
    );

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => setOpen(true)}
      >
        Gerenciar listas
      </Button>
      <Sheet open={open} onOpenChange={setOpen} title="Gerenciar listas">
        <div className="space-y-4">
          <NewListForm />
          {active.length > 0 ? (
            <ul className="space-y-2">
              {active.map((list) => (
                <ListRow
                  key={list.id}
                  list={list}
                  activeListId={activeListId}
                />
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">Nenhuma lista criada.</p>
          )}
          {archived.length > 0 && (
            <section
              aria-labelledby="archived-lists-heading"
              className="space-y-2"
            >
              <h3
                id="archived-lists-heading"
                className="text-sm font-medium text-muted-foreground"
              >
                Arquivadas
              </h3>
              <ul className="space-y-2">
                {archived.map((list) => (
                  <ListRow
                    key={list.id}
                    list={list}
                    activeListId={activeListId}
                    archived
                  />
                ))}
              </ul>
            </section>
          )}
        </div>
      </Sheet>
    </>
  );
}
