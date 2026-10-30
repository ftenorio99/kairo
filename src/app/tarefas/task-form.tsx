"use client";

import { useId, useRef, useState, useTransition, type FormEvent } from "react";

import { createTask, updateTask } from "@/app/actions/tasks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { TaskList } from "@/lib/lists/types";
import type { Task } from "@/lib/tasks/types";

export const SAVE_ERROR = "Não foi possível salvar. Tente de novo.";

type Field = "title" | "description" | "dueDate" | "dueTime" | "listId";

// O <select> nativo usa a aparência do Input (SPEC-12: sem componente novo para um campo só).
const SELECT_CLASS =
  "h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30";

type TaskFormProps = {
  mode: "create" | "edit";
  task?: Task;
  // Listas do usuário, para o campo "Lista".
  lists?: TaskList[];
  // Na criação, a lista do filtro ativo: a tarefa nasce nela mesmo sem abrir os detalhes.
  defaultListId?: string | null;
  onDone?: () => void;
  onCancel?: () => void;
};

export function TaskForm({
  mode,
  task,
  lists = [],
  defaultListId = null,
  onDone,
  onCancel,
}: TaskFormProps) {
  const id = useId();
  const titleRef = useRef<HTMLInputElement>(null);
  const [isPending, startTransition] = useTransition();

  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [dueDate, setDueDate] = useState(task?.dueDate ?? "");
  const [dueTime, setDueTime] = useState(task?.dueTime ?? "");
  // "" é "Sem lista". Uma lista que não está entre as do usuário (excluída em outra aba) conta como nenhuma.
  const initialListId = task ? task.listId : defaultListId;
  const [listId, setListId] = useState(
    lists.some((list) => list.id === initialListId) ? initialListId! : "",
  );
  // Na criação, os campos opcionais ficam escondidos para a criação rápida ser só o título.
  const [showDetails, setShowDetails] = useState(mode === "edit");

  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [failure, setFailure] = useState<string | null>(null);
  // Durante o envio os campos ficam só de leitura (e não desabilitados), para o foco
  // poder voltar ao título e nada digitado nesse meio-tempo ser apagado ao limpar.

  function changeDueDate(value: string) {
    setDueDate(value);
    // Hora sem data não tem sentido (#10): apagar a data apaga a hora.
    if (!value) setDueTime("");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    setFailure(null);

    // Data e hora vão sempre juntas, como a updateTask exige.
    const details = {
      description: description.trim() || null,
      dueDate: dueDate || null,
      dueTime: (dueDate && dueTime) || null,
    };
    // Na criação, sem lista é o mesmo que não mandar o campo. Com os detalhes fechados,
    // vale a lista do filtro ativo.
    const chosenList = showDetails ? listId : defaultListId;
    const list = chosenList ? { listId: chosenList } : {};

    startTransition(async () => {
      try {
        const result =
          mode === "edit" && task
            ? await updateTask({
                id: task.id,
                title,
                ...details,
                listId: listId || null,
              })
            : await createTask(
                showDetails
                  ? { title, ...details, ...list }
                  : { title, ...list },
              );

        if (!result.ok) {
          setErrors(result.errors);
          // O erro da lista fica embaixo do campo "Lista", que só existe nos detalhes.
          if (result.errors.listId) setShowDetails(true);
          return;
        }

        if (mode === "create") {
          setTitle("");
          setDescription("");
          setDueDate("");
          setDueTime("");
          setListId(defaultListId ?? "");
          titleRef.current?.focus();
        }
        onDone?.();
      } catch {
        setFailure(SAVE_ERROR);
      }
    });
  }

  function fieldProps(field: Field) {
    const message = errors[field]?.[0];
    return {
      id: `${id}-${field}`,
      "aria-invalid": message ? true : undefined,
      "aria-describedby": message ? `${id}-${field}-error` : undefined,
    };
  }

  function fieldError(field: Field) {
    const message = errors[field]?.[0];
    if (!message) return null;
    return (
      <p id={`${id}-${field}-error`} className="text-sm text-destructive">
        {message}
      </p>
    );
  }

  const generalError = failure ?? errors.id?.[0];

  return (
    <form onSubmit={handleSubmit} className="space-y-3" noValidate>
      <div className="space-y-1">
        <Label htmlFor={`${id}-title`}>Título</Label>
        <Input
          ref={titleRef}
          {...fieldProps("title")}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          autoComplete="off"
          readOnly={isPending}
          autoFocus={mode === "edit"}
        />
        {fieldError("title")}
      </div>

      {showDetails && (
        <>
          <div className="space-y-1">
            <Label htmlFor={`${id}-description`}>Descrição</Label>
            <Textarea
              {...fieldProps("description")}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              readOnly={isPending}
            />
            {fieldError("description")}
          </div>
          <div className="flex flex-wrap gap-3">
            <div className="min-w-0 flex-1 space-y-1">
              <Label htmlFor={`${id}-dueDate`}>Data</Label>
              <Input
                {...fieldProps("dueDate")}
                type="date"
                value={dueDate}
                onChange={(event) => changeDueDate(event.target.value)}
                readOnly={isPending}
              />
              {fieldError("dueDate")}
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <Label htmlFor={`${id}-dueTime`}>Hora</Label>
              <Input
                {...fieldProps("dueTime")}
                type="time"
                value={dueTime}
                onChange={(event) => setDueTime(event.target.value)}
                readOnly={isPending}
                disabled={!dueDate}
              />
              {fieldError("dueTime")}
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${id}-listId`}>Lista</Label>
            <select
              {...fieldProps("listId")}
              className={SELECT_CLASS}
              value={listId}
              onChange={(event) => setListId(event.target.value)}
              disabled={isPending}
            >
              <option value="">Sem lista</option>
              {lists.map((list) => (
                <option key={list.id} value={list.id}>
                  {list.name}
                </option>
              ))}
            </select>
            {fieldError("listId")}
          </div>
        </>
      )}

      {generalError && (
        <p role="alert" className="text-sm text-destructive">
          {generalError}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {mode === "create" ? (
          <>
            <Button type="submit" disabled={isPending}>
              Adicionar
            </Button>
            <Button
              type="button"
              variant="ghost"
              aria-expanded={showDetails}
              onClick={() => setShowDetails((shown) => !shown)}
              disabled={isPending}
            >
              Mais detalhes
            </Button>
          </>
        ) : (
          <>
            <Button type="submit" disabled={isPending}>
              Salvar
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={isPending}
            >
              Cancelar
            </Button>
          </>
        )}
      </div>
    </form>
  );
}
