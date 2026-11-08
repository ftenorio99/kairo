import type { ReminderValue } from "@/lib/reminders/types";

export type { ActionResult } from "@/lib/tasks/types";

// Repetição de um evento (F7, ADR 0012): sempre a cada 1 período, a partir do início.
export const REPEAT_VALUES = ["daily", "weekly", "monthly", "yearly"] as const;
export type Repeat = (typeof REPEAT_VALUES)[number];

// Alcance de uma edição ou exclusão numa ocorrência de série (F7, SPEC-50): "this" é só a
// ocorrência, "following" é ela e as seguintes, "all" é a série inteira.
export const OCCURRENCE_SCOPES = ["this", "following", "all"] as const;
export type OccurrenceScope = (typeof OCCURRENCE_SCOPES)[number];

// Exceção de uma série (ADR 0013): a ocorrência da data original `occurrenceDate`, cancelada
// ou com os próprios campos. Na cancelada, os campos são null. Horas em "HH:MM".
export type EventException = {
  occurrenceDate: string;
  cancelled: boolean;
  title: string | null;
  description: string | null;
  location: string | null;
  allDay: boolean;
  startDate: string | null;
  startTime: string | null;
  endDate: string | null;
  endTime: string | null;
  updatedAt: Date;
};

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
  // Regra de repetição (null = não repete) e último dia em que uma ocorrência pode começar
  // (inclusivo; null = sem fim).
  repeat: Repeat | null;
  repeatUntil: string | null;
  // Data de início da ocorrência (ADR 0012). Num evento comum, é a startDate. Nas
  // ocorrências que a agenda expande, startDate e endDate já são os da ocorrência. Na lista
  // de /eventos, a série mantém as datas originais (as do formulário de edição) e esta data
  // marca a próxima ou a última ocorrência.
  occurrenceDate: string;
  // Lembretes ativos, na ordem em que disparam (SPEC-26).
  reminders: ReminderValue[];
  createdAt: Date;
  updatedAt: Date;
};
