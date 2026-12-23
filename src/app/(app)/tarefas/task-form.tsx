"use client";

import { useId, useRef, useState, useTransition, type FormEvent } from "react";

import { createTask, updateTask } from "@/app/actions/tasks";
import { RemindersField, SELECT_CLASS } from "@/components/reminders-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NO_REPEAT_LABEL, REPEAT_OPTIONS } from "@/lib/events/recurrence";
import type { Repeat } from "@/lib/events/types";
import type { TaskList } from "@/lib/lists/types";
import type { ReminderValue } from "@/lib/reminders/types";
import { DESCRIPTION_MAX } from "@/lib/tasks/schema";
import {
  PRIORITY_LABELS,
  TASK_PRIORITIES,
  type Task,
  type TaskPriority,
} from "@/lib/tasks/types";
import { cn } from "@/lib/utils";

export const SAVE_ERROR = "Não foi possível salvar. Tente de novo.";

// A partir de 90% do limite, o contador da descrição muda de cor e avisa (#164).
const DESCRIPTION_WARNING_AT = DESCRIPTION_MAX * 0.9;

type Field =
  | "title"
  | "description"
  | "dueDate"
  | "dueTime"
  | "repeat"
  | "repeatUntil"
  | "priority"
  | "listId"
  | "reminders";

type TaskFormProps = {
  mode: "create" | "edit";
  task?: Task;
  // Listas do usuário, para o campo "Lista".
  lists?: TaskList[];
  // Na criação, a lista do filtro ativo: a tarefa nasce nela mesmo sem abrir os detalhes.
  defaultListId?: string | null;
  // Horário dos Ajustes para o lembrete "no dia anterior" (SPEC-26).
  allDayTime?: string | null;
  // Na criação pelo painel "Nova tarefa" (SPEC-92): o título já digitado na linha e os
  // detalhes já abertos.
  initialTitle?: string;
  detailed?: boolean;
  // Na linha de criação, "Mais detalhes" abre o painel com o título digitado em vez de
  // expandir os campos ali mesmo.
  onMoreDetails?: (title: string) => void;
  // Chamado depois de criar a tarefa, com o item devolvido pelo servidor.
  onCreated?: (task: Task) => void;
  onDone?: () => void;
  onCancel?: () => void;
};

export function TaskForm({
  mode,
  task,
  lists = [],
  defaultListId = null,
  allDayTime = null,
  initialTitle = "",
  detailed = false,
  onMoreDetails,
  onCreated,
  onDone,
  onCancel,
}: TaskFormProps) {
  const id = useId();
  const titleRef = useRef<HTMLInputElement>(null);
  const [isPending, startTransition] = useTransition();

  const [title, setTitle] = useState(task?.title ?? initialTitle);
  const [description, setDescription] = useState(task?.description ?? "");
  const [dueDate, setDueDate] = useState(task?.dueDate ?? "");
  const [dueTime, setDueTime] = useState(task?.dueTime ?? "");
  const [priority, setPriority] = useState<TaskPriority>(
    task?.priority ?? "medium",
  );
  // "" é "Não repete"; o Até vazio é sem fim (SPEC-51).
  const [repeat, setRepeat] = useState<Repeat | "">(task?.repeat ?? "");
  const [repeatUntil, setRepeatUntil] = useState(task?.repeatUntil ?? "");
  // Até 5 lembretes, na ordem em que disparam (SPEC-27).
  const [reminders, setReminders] = useState<ReminderValue[]>(
    task?.reminders ?? [],
  );
  // "" é "Sem lista". Uma lista que não está entre as do usuário (excluída em outra aba) conta como nenhuma.
  const initialListId = task ? task.listId : defaultListId;
  const [listId, setListId] = useState(
    lists.some((list) => list.id === initialListId) ? initialListId! : "",
  );
  // O seletor oferece as listas ativas e, na edição, a lista atual da tarefa se estiver arquivada.
  const listOptions = lists.filter(
    (list) => !list.archivedAt || (task && list.id === task.listId),
  );
  // Na criação, os campos opcionais ficam escondidos para a criação rápida ser só o título.
  const [showDetails, setShowDetails] = useState(mode === "edit" || detailed);

  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [failure, setFailure] = useState<string | null>(null);
  // Durante o envio os campos ficam só de leitura (e não desabilitados), para o foco
  // poder voltar ao título e nada digitado nesse meio-tempo ser apagado ao limpar.

  // Corrigir um campo tira o erro dele sem esperar o próximo envio (#220); os erros dos
  // outros campos continuam até serem corrigidos ou o formulário ser reenviado.
  function clearErrors(...fields: Field[]) {
    setErrors((current) => {
      const next = { ...current };
      let changed = false;
      for (const field of fields) {
        if (!(field in next)) continue;
        delete next[field];
        changed = true;
      }
      return changed ? next : current;
    });
  }

  function changeDueDate(value: string) {
    setDueDate(value);
    clearErrors("dueDate");
    // Hora sem data não tem sentido (#10): apagar a data apaga a hora, o lembrete e a
    // repetição, que parte da data (SPEC-51).
    if (!value) {
      setDueTime("");
      setReminders([]);
      setRepeat("");
      setRepeatUntil("");
      clearErrors("dueTime", "reminders", "repeat", "repeatUntil");
    }
  }

  // Ganhar ou perder a hora muda as opções de lembrete: a lista de lembretes esvazia.
  function changeDueTime(value: string) {
    clearErrors("dueTime");
    if (Boolean(value) !== Boolean(dueTime)) {
      setReminders([]);
      clearErrors("reminders");
    }
    setDueTime(value);
  }

  // Voltar para "Não repete" limpa o Até.
  function changeRepeat(value: Repeat | "") {
    setRepeat(value);
    clearErrors("repeat");
    if (!value) {
      setRepeatUntil("");
      clearErrors("repeatUntil");
    }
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
      reminders: dueDate ? reminders : [],
      repeat: (dueDate && repeat) || null,
      repeatUntil: (dueDate && repeat && repeatUntil) || null,
      priority,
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
          setReminders([]);
          setRepeat("");
          setRepeatUntil("");
          setPriority("medium");
          setListId(defaultListId ?? "");
          onCreated?.(result.data);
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
  const nearDescriptionLimit = description.length >= DESCRIPTION_WARNING_AT;
  const descriptionCountId = `${id}-description-count`;

  return (
    <form onSubmit={handleSubmit} className="space-y-3" noValidate>
      <div className="space-y-1">
        <Label htmlFor={`${id}-title`}>Título</Label>
        <Input
          ref={titleRef}
          {...fieldProps("title")}
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
            clearErrors("title");
          }}
          autoComplete="off"
          readOnly={isPending}
          autoFocus={mode === "edit" || detailed}
        />
        {fieldError("title")}
      </div>

      {showDetails && (
        <>
          <div className="space-y-1">
            <Label htmlFor={`${id}-description`}>Descrição</Label>
            <Textarea
              {...fieldProps("description")}
              // O contador descreve o campo junto com o erro, quando houver.
              aria-describedby={[
                fieldProps("description")["aria-describedby"],
                descriptionCountId,
              ]
                .filter(Boolean)
                .join(" ")}
              value={description}
              onChange={(event) => {
                setDescription(event.target.value);
                clearErrors("description");
              }}
              readOnly={isPending}
            />
            <p
              id={descriptionCountId}
              className={cn(
                "font-mono text-xs tabular-nums",
                nearDescriptionLimit ? "text-warning" : "text-muted-foreground",
              )}
            >
              {description.length} / {DESCRIPTION_MAX}
            </p>
            {/* Sempre montado e com texto fixo: o leitor de tela anuncia uma vez só. */}
            <p role="status" className="sr-only">
              {nearDescriptionLimit &&
                `A descrição está perto do limite de ${DESCRIPTION_MAX} caracteres.`}
            </p>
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
                onChange={(event) => changeDueTime(event.target.value)}
                readOnly={isPending}
                disabled={!dueDate}
              />
              {fieldError("dueTime")}
            </div>
          </div>
          {dueDate && (
            <div className="flex flex-wrap gap-3">
              <div className="min-w-0 flex-1 space-y-1">
                <Label htmlFor={`${id}-repeat`}>Repetir</Label>
                <select
                  {...fieldProps("repeat")}
                  className={SELECT_CLASS}
                  value={repeat}
                  onChange={(change) =>
                    changeRepeat(change.target.value as Repeat | "")
                  }
                  disabled={isPending}
                >
                  <option value="">{NO_REPEAT_LABEL}</option>
                  {REPEAT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {fieldError("repeat")}
              </div>
              {repeat && (
                <div className="min-w-0 flex-1 space-y-1">
                  <Label htmlFor={`${id}-repeatUntil`}>Até</Label>
                  <Input
                    {...fieldProps("repeatUntil")}
                    type="date"
                    value={repeatUntil}
                    onChange={(change) => {
                      setRepeatUntil(change.target.value);
                      clearErrors("repeatUntil");
                    }}
                    readOnly={isPending}
                  />
                  {fieldError("repeatUntil")}
                </div>
              )}
            </div>
          )}
          {dueDate && (
            <RemindersField
              id={`${id}-reminders`}
              timed={Boolean(dueTime)}
              allDayTime={allDayTime}
              value={reminders}
              onChange={(value) => {
                setReminders(value);
                clearErrors("reminders");
              }}
              disabled={isPending}
              error={errors.reminders?.[0]}
            />
          )}
          <div className="space-y-1">
            <Label htmlFor={`${id}-priority`}>Prioridade</Label>
            <select
              {...fieldProps("priority")}
              className={SELECT_CLASS}
              value={priority}
              onChange={(change) => {
                setPriority(change.target.value as TaskPriority);
                clearErrors("priority");
              }}
              disabled={isPending}
            >
              {TASK_PRIORITIES.map((value) => (
                <option key={value} value={value}>
                  {PRIORITY_LABELS[value]}
                </option>
              ))}
            </select>
            {fieldError("priority")}
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${id}-listId`}>Lista</Label>
            <select
              {...fieldProps("listId")}
              className={SELECT_CLASS}
              value={listId}
              onChange={(event) => {
                setListId(event.target.value);
                clearErrors("listId");
              }}
              disabled={isPending}
            >
              <option value="">Sem lista</option>
              {listOptions.map((list) => (
                <option key={list.id} value={list.id}>
                  {list.archivedAt ? `${list.name} (arquivada)` : list.name}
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
            {onMoreDetails ? (
              <Button
                type="button"
                variant="ghost"
                aria-haspopup="dialog"
                onClick={() => onMoreDetails(title)}
                disabled={isPending}
              >
                Mais detalhes
              </Button>
            ) : (
              !detailed && (
                <Button
                  type="button"
                  variant="ghost"
                  aria-expanded={showDetails}
                  onClick={() => setShowDetails((shown) => !shown)}
                  disabled={isPending}
                >
                  Mais detalhes
                </Button>
              )
            )}
            {detailed && onCancel && (
              <Button
                type="button"
                variant="outline"
                onClick={onCancel}
                disabled={isPending}
              >
                Cancelar
              </Button>
            )}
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
