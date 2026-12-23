"use client";

import { useId, useState, useTransition, type FormEvent } from "react";

import { saveReminderSettings } from "@/app/actions/reminders";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const SAVED = "Horário salvo.";
export const SAVE_ERROR = "Não foi possível salvar. Tente de novo.";

type ReminderSettingsProps = {
  initialAllDayTime: string | null;
};

// Seção Lembretes dos Ajustes (SPEC-26): o horário do lembrete "no dia anterior" de eventos
// de dia inteiro e tarefas só com data. Vazio desliga esses lembretes.
export function ReminderSettings({ initialAllDayTime }: ReminderSettingsProps) {
  const id = useId();
  const [allDayTime, setAllDayTime] = useState(initialAllDayTime ?? "");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    setMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        const result = await saveReminderSettings({ allDayTime });
        if (!result.ok) {
          setError(result.errors.allDayTime?.[0] ?? SAVE_ERROR);
          return;
        }
        setAllDayTime(result.data.allDayTime ?? "");
        setMessage(SAVED);
      } catch {
        setError(SAVE_ERROR);
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3" noValidate>
      <div className="space-y-1">
        <Label htmlFor={`${id}-allDayTime`}>
          Horário do aviso, no dia anterior, de eventos de dia inteiro e tarefas
          só com data
        </Label>
        <Input
          id={`${id}-allDayTime`}
          type="time"
          className="w-40 font-mono"
          value={allDayTime}
          onChange={(change) => {
            setAllDayTime(change.target.value);
            setError(null);
            setMessage(null);
          }}
          readOnly={isPending}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        {error && (
          <p id={`${id}-error`} className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
      <Button type="submit" disabled={isPending}>
        Salvar
      </Button>
      {message && (
        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      )}
    </form>
  );
}
