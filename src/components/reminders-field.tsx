"use client";

import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  DAY_BEFORE,
  MAX_REMINDERS_PER_ITEM,
  REMINDER_OFFSETS,
  reminderLabel,
} from "@/lib/reminders/options";
import type { ReminderValue } from "@/lib/reminders/types";

// O <select> nativo usa a aparência do Input (SPEC-12: sem componente novo para um campo só).
// As opções têm fundo e texto opacos do tema: com o campo transparente, o navegador desenhava
// a lista com o cinza dele e o texto claro do tema escuro, sem contraste (#101).
export const SELECT_CLASS =
  "h-8 w-full min-w-0 border border-input bg-transparent px-2.5 py-1 text-base transition-colors outline-none focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive md:text-sm dark:bg-input/30 [&_option]:bg-popover [&_option]:text-popover-foreground";

export const NO_ALL_DAY_TIME =
  "Para lembrar itens sem hora, escolha o horário em";
export const NO_REMINDERS = "Sem lembretes.";

type RemindersFieldProps = {
  id: string;
  value: ReminderValue[];
  onChange: (value: ReminderValue[]) => void;
  // O item tem hora (evento com hora, tarefa com data e hora).
  timed: boolean;
  // Horário dos Ajustes para o "no dia anterior", ou null se não configurado.
  allDayTime: string | null;
  disabled?: boolean;
  error?: string;
};

// Ordem em que disparam: a maior antecedência primeiro (SPEC-27).
function byFiring(values: ReminderValue[]): ReminderValue[] {
  const offset = (value: ReminderValue) =>
    value === DAY_BEFORE ? Infinity : value;
  return [...values].sort((a, b) => offset(b) - offset(a));
}

function fromOption(option: string): ReminderValue {
  return option === DAY_BEFORE ? DAY_BEFORE : Number(option);
}

// Lista "Lembretes" dos formulários de evento e de tarefa (SPEC-26 e SPEC-27): até 5
// antecedências distintas em itens com hora; no máximo 1 "no dia anterior", no horário
// dos Ajustes, em itens sem hora.
export function RemindersField({
  id,
  value,
  onChange,
  timed,
  allDayTime,
  disabled = false,
  error,
}: RemindersFieldProps) {
  const unavailable = !timed && !allDayTime;
  const max = timed ? MAX_REMINDERS_PER_ITEM : 1;
  const legendId = `${id}-legend`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;

  // A primeira antecedência ainda não usada, na ordem da lista de opções.
  function add() {
    const next = timed
      ? REMINDER_OFFSETS.find((offset) => !value.includes(offset))
      : DAY_BEFORE;
    if (next === undefined) return;
    onChange(byFiring([...value, next]));
  }

  function change(index: number, option: string) {
    onChange(
      byFiring(
        value.map((item, i) => (i === index ? fromOption(option) : item)),
      ),
    );
  }

  function remove(index: number) {
    onChange(value.filter((_, i) => i !== index));
  }

  return (
    <fieldset
      className="space-y-2"
      aria-labelledby={legendId}
      aria-describedby={
        [unavailable ? hintId : null, error ? errorId : null]
          .filter(Boolean)
          .join(" ") || undefined
      }
    >
      <legend id={legendId} className="text-sm font-medium">
        Lembretes
      </legend>

      {unavailable ? (
        <p id={hintId} className="text-sm text-muted-foreground">
          {NO_ALL_DAY_TIME}{" "}
          <Link href="/ajustes" className="underline underline-offset-4">
            Ajustes
          </Link>
          .
        </p>
      ) : (
        <>
          {value.length === 0 ? (
            <p className="text-sm text-muted-foreground">{NO_REMINDERS}</p>
          ) : (
            <ul className="space-y-2">
              {value.map((item, index) => (
                // Os valores são distintos: servem de chave mesmo com a lista reordenada.
                <li key={String(item)} className="flex gap-2">
                  <select
                    className={SELECT_CLASS}
                    aria-label={`Lembrete ${index + 1}`}
                    aria-invalid={error ? true : undefined}
                    value={String(item)}
                    onChange={(event) => change(index, event.target.value)}
                    disabled={disabled}
                  >
                    {timed ? (
                      REMINDER_OFFSETS.map((offset) => (
                        <option
                          key={offset}
                          value={String(offset)}
                          // Uma antecedência já usada em outra linha não pode ser repetida.
                          disabled={offset !== item && value.includes(offset)}
                        >
                          {reminderLabel(offset)}
                        </option>
                      ))
                    ) : (
                      <option value={DAY_BEFORE}>
                        {reminderLabel(DAY_BEFORE, allDayTime)}
                      </option>
                    )}
                  </select>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => remove(index)}
                    disabled={disabled}
                    aria-label={`Remover lembrete ${index + 1}`}
                  >
                    Remover
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {value.length < max && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={add}
              disabled={disabled}
            >
              Adicionar lembrete
            </Button>
          )}
        </>
      )}

      {error && (
        <p id={errorId} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  );
}
