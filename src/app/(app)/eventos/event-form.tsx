"use client";

import { useId, useRef, useState, useTransition, type FormEvent } from "react";

import {
  createEvent,
  updateEvent,
  updateEventOccurrence,
} from "@/app/actions/events";
import { RemindersField, SELECT_CLASS } from "@/components/reminders-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { addOneHour } from "@/lib/events/format";
import { NO_REPEAT_LABEL, REPEAT_OPTIONS } from "@/lib/events/recurrence";
import type { CalendarEvent, Repeat } from "@/lib/events/types";
import type { ReminderValue } from "@/lib/reminders/types";

export const SAVE_ERROR = "Não foi possível salvar. Tente de novo.";

type Field =
  | "title"
  | "allDay"
  | "startDate"
  | "startTime"
  | "endDate"
  | "endTime"
  | "repeat"
  | "repeatUntil"
  | "reminders"
  | "location"
  | "description";

type EventFormProps = {
  mode: "create" | "edit";
  event?: CalendarEvent;
  // "AAAA-MM-DD" em America/Sao_Paulo: a data inicial de um evento novo.
  today: string;
  // Horário dos Ajustes para o lembrete "no dia anterior" (SPEC-26).
  allDayTime?: string | null;
  // Edição de uma ocorrência da série (SPEC-50): a data original e o alcance. Sem ela, a
  // edição vale para a série inteira.
  occurrence?: { date: string; scope: "this" | "following" };
  // Na criação pelo painel "Novo evento" (SPEC-93): o que já foi preenchido na linha e os
  // detalhes já abertos.
  initial?: EventFormInitial;
  detailed?: boolean;
  // Na linha de criação, "Mais detalhes" abre o painel com o que já foi preenchido em vez
  // de expandir os campos ali mesmo.
  onMoreDetails?: (values: EventFormInitial) => void;
  onDone?: () => void;
  onCancel?: () => void;
};

export type EventFormInitial = {
  title: string;
  allDay: boolean;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
};

export function EventForm({
  mode,
  event,
  today,
  allDayTime = null,
  occurrence,
  initial,
  detailed = false,
  onMoreDetails,
  onDone,
  onCancel,
}: EventFormProps) {
  const id = useId();
  const titleRef = useRef<HTMLInputElement>(null);
  const [isPending, startTransition] = useTransition();

  const [title, setTitle] = useState(event?.title ?? initial?.title ?? "");
  const [allDay, setAllDay] = useState(
    event?.allDay ?? initial?.allDay ?? false,
  );
  const [startDate, setStartDate] = useState(
    event?.startDate ?? initial?.startDate ?? today,
  );
  const [startTime, setStartTime] = useState(
    event?.startTime ?? initial?.startTime ?? "",
  );
  const [endDate, setEndDate] = useState(
    event?.endDate ?? initial?.endDate ?? today,
  );
  const [endTime, setEndTime] = useState(
    event?.endTime ?? initial?.endTime ?? "",
  );
  // "" é "Não repete"; o Até vazio é sem fim (SPEC-49).
  const [repeat, setRepeat] = useState<Repeat | "">(event?.repeat ?? "");
  const [repeatUntil, setRepeatUntil] = useState(event?.repeatUntil ?? "");
  const [location, setLocation] = useState(event?.location ?? "");
  const [description, setDescription] = useState(event?.description ?? "");
  // Até 5 lembretes, na ordem em que disparam (SPEC-27).
  const [reminders, setReminders] = useState<ReminderValue[]>(
    event?.reminders ?? [],
  );
  // Na criação, local e descrição ficam escondidos até "Mais detalhes".
  const [showDetails, setShowDetails] = useState(mode === "edit" || detailed);

  // "Só este" não mexe na repetição nem nos lembretes, que são da série.
  const onlyThis = occurrence?.scope === "this";

  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [failure, setFailure] = useState<string | null>(null);

  // Corrigir um campo tira o erro dele sem esperar o próximo envio (#220).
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

  function changeAllDay(checked: boolean) {
    setAllDay(checked);
    // As opções de lembrete mudam com o tipo de horário: a lista de lembretes esvazia.
    setReminders([]);
    // Ao voltar para "com hora", as horas recomeçam vazias.
    if (!checked) {
      setStartTime("");
      setEndTime("");
    }
    clearErrors("allDay", "startTime", "endTime", "reminders");
  }

  // Uma data de fim vazia ou antes do início acompanha a data de início.
  function changeStartDate(value: string) {
    setStartDate(value);
    clearErrors("startDate");
    if (value && (!endDate || endDate < value)) {
      setEndDate(value);
      clearErrors("endDate");
    }
  }

  // Um fim vazio ou que não vem depois do início vira início + 1 hora. Um fim válido fica.
  function changeStartTime(value: string) {
    setStartTime(value);
    clearErrors("startTime");
    if (!value || !startDate) return;

    const endIsAfterStart =
      endTime !== "" &&
      (endDate > startDate || (endDate === startDate && endTime > value));
    if (endIsAfterStart) return;

    const end = addOneHour(startDate, value);
    setEndDate(end.date);
    setEndTime(end.time);
    clearErrors("endDate", "endTime");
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

  function reset() {
    setTitle("");
    setAllDay(false);
    setStartDate(today);
    setStartTime("");
    setEndDate(today);
    setEndTime("");
    setRepeat("");
    setRepeatUntil("");
    setLocation("");
    setDescription("");
    setReminders([]);
  }

  function handleSubmit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    setErrors({});
    setFailure(null);

    // A edição substitui todos os campos, então o formulário sempre manda todos.
    const fields = {
      title,
      allDay,
      startDate,
      startTime: allDay ? null : startTime || null,
      endDate,
      endTime: allDay ? null : endTime || null,
      repeat: repeat || null,
      repeatUntil: repeat ? repeatUntil || null : null,
      location: location.trim() || null,
      description: description.trim() || null,
      reminders,
    };

    startTransition(async () => {
      try {
        const result = await save(fields);

        if (!result.ok) {
          setErrors(result.errors);
          // Os erros de local e descrição ficam nos detalhes.
          if (result.errors.location || result.errors.description)
            setShowDetails(true);
          return;
        }

        if (mode === "create") {
          reset();
          titleRef.current?.focus();
        }
        onDone?.();
      } catch {
        setFailure(SAVE_ERROR);
      }
    });
  }

  function save(fields: Parameters<typeof createEvent>[0]) {
    if (mode === "edit" && event && occurrence) {
      const key = { id: event.id, occurrenceDate: occurrence.date };
      if (occurrence.scope === "following")
        return updateEventOccurrence({ ...key, ...fields, scope: "following" });
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { repeat, repeatUntil, reminders, ...own } = fields;
      return updateEventOccurrence({ ...key, ...own, scope: "this" });
    }
    if (mode === "edit" && event)
      return updateEvent({ id: event.id, ...fields });
    return createEvent(fields);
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

  const generalError = failure ?? errors.id?.[0] ?? errors.allDay?.[0];

  return (
    <form onSubmit={handleSubmit} className="space-y-3" noValidate>
      <div className="space-y-1">
        <Label htmlFor={`${id}-title`}>Título</Label>
        <Input
          ref={titleRef}
          {...fieldProps("title")}
          value={title}
          onChange={(change) => {
            setTitle(change.target.value);
            clearErrors("title");
          }}
          autoComplete="off"
          readOnly={isPending}
          autoFocus={mode === "edit"}
        />
        {fieldError("title")}
      </div>

      <Label id={`${id}-allDay`} className="w-fit">
        <Checkbox
          checked={allDay}
          onCheckedChange={changeAllDay}
          disabled={isPending}
          aria-labelledby={`${id}-allDay`}
        />
        Dia inteiro
      </Label>

      <fieldset className="space-y-1">
        <legend className="text-sm font-medium">Início</legend>
        <div className="flex flex-wrap gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <Label htmlFor={`${id}-startDate`}>Data de início</Label>
            <Input
              {...fieldProps("startDate")}
              type="date"
              value={startDate}
              onChange={(change) => changeStartDate(change.target.value)}
              readOnly={isPending}
            />
            {fieldError("startDate")}
          </div>
          {!allDay && (
            <div className="min-w-0 flex-1 space-y-1">
              <Label htmlFor={`${id}-startTime`}>Hora de início</Label>
              <Input
                {...fieldProps("startTime")}
                type="time"
                value={startTime}
                onChange={(change) => changeStartTime(change.target.value)}
                readOnly={isPending}
              />
              {fieldError("startTime")}
            </div>
          )}
        </div>
      </fieldset>

      <fieldset className="space-y-1">
        <legend className="text-sm font-medium">Fim</legend>
        <div className="flex flex-wrap gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <Label htmlFor={`${id}-endDate`}>Data de fim</Label>
            <Input
              {...fieldProps("endDate")}
              type="date"
              value={endDate}
              onChange={(change) => {
                setEndDate(change.target.value);
                clearErrors("endDate");
              }}
              readOnly={isPending}
            />
            {fieldError("endDate")}
          </div>
          {!allDay && (
            <div className="min-w-0 flex-1 space-y-1">
              <Label htmlFor={`${id}-endTime`}>Hora de fim</Label>
              <Input
                {...fieldProps("endTime")}
                type="time"
                value={endTime}
                onChange={(change) => {
                  setEndTime(change.target.value);
                  clearErrors("endTime");
                }}
                readOnly={isPending}
              />
              {fieldError("endTime")}
            </div>
          )}
        </div>
      </fieldset>

      {!onlyThis && (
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

      {!onlyThis && (
        <RemindersField
          id={`${id}-reminders`}
          timed={!allDay}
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

      {showDetails && (
        <>
          <div className="space-y-1">
            <Label htmlFor={`${id}-location`}>Local</Label>
            <Input
              {...fieldProps("location")}
              value={location}
              onChange={(change) => {
                setLocation(change.target.value);
                clearErrors("location");
              }}
              autoComplete="off"
              readOnly={isPending}
            />
            {fieldError("location")}
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${id}-description`}>Descrição</Label>
            <Textarea
              {...fieldProps("description")}
              value={description}
              onChange={(change) => {
                setDescription(change.target.value);
                clearErrors("description");
              }}
              readOnly={isPending}
            />
            {fieldError("description")}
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
                onClick={() =>
                  onMoreDetails({
                    title,
                    allDay,
                    startDate,
                    startTime,
                    endDate,
                    endTime,
                  })
                }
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
