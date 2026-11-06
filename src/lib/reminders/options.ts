import type { ReminderValue } from "./types";

// Opções de lembrete (SPEC-26). Itens com hora usam uma antecedência em minutos; itens sem
// hora (evento de dia inteiro, tarefa só com data) usam "no dia anterior", no horário dos
// Ajustes.

export const DAY_BEFORE = "day-before" as const;

// Até 5 lembretes por item com hora (SPEC-27). O item sem hora só tem o "no dia anterior",
// então fica com no máximo 1.
export const MAX_REMINDERS_PER_ITEM = 5;

export const REMINDER_OFFSETS = [
  0, 5, 15, 30, 60, 120, 1440, 2880, 10080,
] as const;

const OFFSET_LABELS: Record<(typeof REMINDER_OFFSETS)[number], string> = {
  0: "Na hora",
  5: "5 minutos antes",
  15: "15 minutos antes",
  30: "30 minutos antes",
  60: "1 hora antes",
  120: "2 horas antes",
  1440: "1 dia antes",
  2880: "2 dias antes",
  10080: "1 semana antes",
};

export function isReminderOffset(value: number): boolean {
  return (REMINDER_OFFSETS as readonly number[]).includes(value);
}

// Rótulo de uma opção. O "no dia anterior" mostra o horário dos Ajustes, quando houver.
export function reminderLabel(
  value: ReminderValue,
  allDayTime: string | null = null,
): string {
  if (value === DAY_BEFORE) {
    return allDayTime ? `No dia anterior, às ${allDayTime}` : "No dia anterior";
  }
  return (
    OFFSET_LABELS[value as (typeof REMINDER_OFFSETS)[number]] ??
    `${value} minutos antes`
  );
}
