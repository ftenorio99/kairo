import type { ReminderValue } from "@/lib/reminders/types";

export type { ActionResult } from "@/lib/tasks/types";

// Evento como as telas recebem: datas em "AAAA-MM-DD" e horas em "HH:MM", locais.
// Sem hora, é de dia inteiro, e endDate é o último dia (docs/adr/0006-modelo-de-horario-dos-eventos.md).
// O nome evita confusão com o Event do DOM.
export type CalendarEvent = {
  id: string;
  title: string;
  description: string | null;
  location: string | null;
  allDay: boolean;
  startDate: string;
  startTime: string | null;
  endDate: string;
  endTime: string | null;
  // Lembretes ativos, na ordem em que disparam (SPEC-26).
  reminders: ReminderValue[];
  createdAt: Date;
  updatedAt: Date;
};
