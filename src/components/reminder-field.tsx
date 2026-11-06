"use client";

import Link from "next/link";

import { Label } from "@/components/ui/label";
import {
  DAY_BEFORE,
  REMINDER_OFFSETS,
  reminderLabel,
} from "@/lib/reminders/options";
import type { ReminderValue } from "@/lib/reminders/types";

// O <select> nativo usa a aparência do Input (SPEC-12: sem componente novo para um campo só).
export const SELECT_CLASS =
  "h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30";

export const NO_ALL_DAY_TIME =
  "Para lembrar itens sem hora, escolha o horário em";

type ReminderFieldProps = {
  id: string;
  // O item tem hora (evento com hora, tarefa com data e hora).
  timed: boolean;
  // Horário dos Ajustes para o "no dia anterior", ou null se não configurado.
  allDayTime: string | null;
  value: ReminderValue | null;
  onChange: (value: ReminderValue | null) => void;
  disabled?: boolean;
  error?: string;
};

function toOption(value: ReminderValue | null) {
  return value === null ? "" : String(value);
}

function fromOption(option: string): ReminderValue | null {
  if (option === "") return null;
  if (option === DAY_BEFORE) return DAY_BEFORE;
  return Number(option);
}

// Campo "Lembrete" dos formulários de evento e de tarefa (SPEC-26): antecedência para itens
// com hora; "no dia anterior", no horário dos Ajustes, para itens sem hora.
export function ReminderField({
  id,
  timed,
  allDayTime,
  value,
  onChange,
  disabled = false,
  error,
}: ReminderFieldProps) {
  const unavailable = !timed && !allDayTime;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy =
    [unavailable ? hintId : null, error ? errorId : null]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <div className="space-y-1">
      <Label htmlFor={id}>Lembrete</Label>
      <select
        id={id}
        className={SELECT_CLASS}
        value={unavailable ? "" : toOption(value)}
        onChange={(change) => onChange(fromOption(change.target.value))}
        disabled={disabled || unavailable}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
      >
        <option value="">Sem lembrete</option>
        {timed
          ? REMINDER_OFFSETS.map((offset) => (
              <option key={offset} value={String(offset)}>
                {reminderLabel(offset)}
              </option>
            ))
          : allDayTime && (
              <option value={DAY_BEFORE}>
                {reminderLabel(DAY_BEFORE, allDayTime)}
              </option>
            )}
      </select>
      {unavailable && (
        <p id={hintId} className="text-sm text-muted-foreground">
          {NO_ALL_DAY_TIME}{" "}
          <Link href="/ajustes" className="underline underline-offset-4">
            Ajustes
          </Link>
          .
        </p>
      )}
      {error && (
        <p id={errorId} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
