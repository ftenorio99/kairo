import { z } from "zod";

import {
  DAY_BEFORE,
  isReminderOffset,
  MAX_REMINDERS_PER_ITEM,
} from "./options";
import type { ReminderValue } from "./types";

// Validação dos lembretes que chegam com um evento ou uma tarefa (SPEC-26, CA3; SPEC-27, CA1).

export const INVALID_REMINDER = "Lembrete inválido.";
export const TOO_MANY_REMINDERS = `Escolha no máximo ${MAX_REMINDERS_PER_ITEM} lembrete${MAX_REMINDERS_PER_ITEM > 1 ? "s" : ""}.`;
export const REMINDER_NEEDS_DATE = "Informe a data para usar um lembrete.";
export const TIMED_NEEDS_OFFSET =
  "Item com hora usa um lembrete de antecedência.";
export const UNTIMED_NEEDS_DAY_BEFORE =
  "Item sem hora só tem o lembrete no dia anterior.";
export const DUPLICATE_REMINDER =
  "Cada lembrete do item precisa ser diferente.";

const reminderValue = z.union(
  [
    z.literal(DAY_BEFORE),
    z.number().int().refine(isReminderOffset, { error: INVALID_REMINDER }),
  ],
  { error: INVALID_REMINDER },
);

export const remindersInput = z
  .array(reminderValue, { error: INVALID_REMINDER })
  .max(MAX_REMINDERS_PER_ITEM, { error: TOO_MANY_REMINDERS })
  // Dois lembretes iguais mandariam duas notificações iguais no mesmo instante.
  .refine((values) => new Set(values).size === values.length, {
    error: DUPLICATE_REMINDER,
  });

// Erro de compatibilidade dos lembretes com o horário do item, ou null. `hasDate` é falso
// só na tarefa sem vencimento; `timed` diz se o item tem hora.
export function reminderScheduleError(
  reminders: ReminderValue[],
  { hasDate, timed }: { hasDate: boolean; timed: boolean },
): string | null {
  if (reminders.length === 0) return null;
  if (!hasDate) return REMINDER_NEEDS_DATE;
  if (timed && reminders.some((value) => value === DAY_BEFORE))
    return TIMED_NEEDS_OFFSET;
  if (!timed && reminders.some((value) => value !== DAY_BEFORE))
    return UNTIMED_NEEDS_DAY_BEFORE;
  return null;
}

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
export const INVALID_TIME = "Use uma hora válida no formato HH:MM.";

// Horário dos Ajustes para o lembrete "no dia anterior". Vazio desliga (vira null).
export const reminderSettingsInput = z.object({
  allDayTime: z
    .string({ error: INVALID_TIME })
    .trim()
    .refine((value) => value === "" || TIME_PATTERN.test(value), {
      error: INVALID_TIME,
    })
    .transform((value) => (value === "" ? null : value))
    .nullable(),
});

export type ReminderSettings = { allDayTime: string | null };
