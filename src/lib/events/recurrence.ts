import { RRule, type Frequency } from "rrule";

import { addDays } from "@/lib/agenda/dates";

import type { Repeat } from "./types";

// Recorrência dos eventos (F7, SPEC-49, ADR 0012). Único módulo que conhece a rrule.
// A biblioteca trabalha só com datas, em horário "flutuante": o DTSTART e o UNTIL são
// Date.UTC da data local, sem hora, e as datas devolvidas são lidas em UTC. Assim nem a
// hora nem o fuso do processo entram na conta; as horas vêm do evento original.

// O que a expansão precisa saber de um evento.
export type Recurring = {
  startDate: string;
  endDate: string;
  repeat: Repeat | null;
  repeatUntil: string | null;
};

export type Occurrence<T extends Recurring> = T & { occurrenceDate: string };

export const REPEAT_OPTIONS: ReadonlyArray<{ value: Repeat; label: string }> = [
  { value: "daily", label: "Todo dia" },
  { value: "weekly", label: "Toda semana" },
  { value: "monthly", label: "Todo mês" },
  { value: "yearly", label: "Todo ano" },
];

export const NO_REPEAT_LABEL = "Não repete";

const FREQUENCY: Record<Repeat, Frequency> = {
  daily: RRule.DAILY,
  weekly: RRule.WEEKLY,
  monthly: RRule.MONTHLY,
  yearly: RRule.YEARLY,
};

// Menor intervalo, em dias, entre duas ocorrências de cada repetição (fevereiro no mensal).
const MIN_INTERVAL_DAYS: Record<Repeat, number> = {
  daily: 1,
  weekly: 7,
  monthly: 28,
  yearly: 365,
};

export const REPEAT_SPAN = "O evento dura mais que o intervalo da repetição.";
export const REPEAT_UNTIL_BEFORE_START = "A repetição termina antes do início.";
export const REPEAT_UNTIL_WITHOUT_REPEAT =
  "Escolha a repetição antes da data final.";

function toUtc(date: string) {
  return new Date(`${date}T00:00:00Z`);
}

function fromUtc(value: Date) {
  return value.toISOString().slice(0, 10);
}

// Dias de calendário entre duas datas locais.
function daysBetween(from: string, to: string) {
  return Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / 86_400_000);
}

function rule(event: Recurring & { repeat: Repeat }) {
  return new RRule({
    freq: FREQUENCY[event.repeat],
    dtstart: toUtc(event.startDate),
    until: event.repeatUntil ? toUtc(event.repeatUntil) : null,
  });
}

// A ocorrência que começa em `start`, com a mesma duração do original (ADR 0006).
export function occurrenceAt<T extends Recurring>(
  event: T,
  start: string,
): Occurrence<T> {
  const duration = daysBetween(event.startDate, event.endDate);
  return {
    ...event,
    startDate: start,
    endDate: addDays(start, duration),
    occurrenceDate: start,
  };
}

// Ocorrências que ocupam algum dia entre `from` e `to`, inclusive, pela sobreposição do
// ADR 0006. Um evento sem repetição volta como ocorrência única, se ocupar o intervalo.
export function expandOccurrences<T extends Recurring>(
  event: T,
  from: string,
  to: string,
): Occurrence<T>[] {
  if (!event.repeat) {
    return event.startDate <= to && event.endDate >= from
      ? [{ ...event, occurrenceDate: event.startDate }]
      : [];
  }

  // Uma ocorrência que começou até `duração` dias antes de `from` ainda o ocupa.
  const duration = daysBetween(event.startDate, event.endDate);
  const starts = rule({ ...event, repeat: event.repeat }).between(
    toUtc(addDays(from, -duration)),
    toUtc(to),
    true,
  );
  return starts
    .map((start) => occurrenceAt(event, fromUtc(start)))
    .filter(
      (occurrence) => occurrence.startDate <= to && occurrence.endDate >= from,
    );
}

// Primeira ocorrência que termina em `today` ou depois (a em andamento conta), ou null.
export function nextOccurrence<T extends Recurring>(
  event: T,
  today: string,
): Occurrence<T> | null {
  if (!event.repeat) {
    return event.endDate >= today
      ? { ...event, occurrenceDate: event.startDate }
      : null;
  }
  const duration = daysBetween(event.startDate, event.endDate);
  const start = rule({ ...event, repeat: event.repeat }).after(
    toUtc(addDays(today, -duration)),
    true,
  );
  return start ? occurrenceAt(event, fromUtc(start)) : null;
}

// Última ocorrência da série, ou null na série sem fim.
export function lastOccurrence<T extends Recurring>(
  event: T,
): Occurrence<T> | null {
  if (!event.repeat) return { ...event, occurrenceDate: event.startDate };
  if (!event.repeatUntil) return null;
  const start = rule({ ...event, repeat: event.repeat }).before(
    toUtc(event.repeatUntil),
    true,
  );
  return start ? occurrenceAt(event, fromUtc(start)) : null;
}

// Próxima data de uma tarefa recorrente concluída (F10, SPEC-51, ADR 0014): a primeira data
// da regra que parte de `due` e é depois de `due` e não antes de `today`. As datas que já
// passaram são puladas, mas o dia da semana, do mês ou do ano da regra fica. Null quando a
// próxima passaria do Até.
export function nextRepeatDate(
  rule: { repeat: Repeat; repeatUntil: string | null },
  due: string,
  today: string,
): string | null {
  const dayAfterDue = addDays(due, 1);
  const from = dayAfterDue > today ? dayAfterDue : today;
  const start = new RRule({
    freq: FREQUENCY[rule.repeat],
    dtstart: toUtc(due),
    until: rule.repeatUntil ? toUtc(rule.repeatUntil) : null,
  }).after(toUtc(from), true);
  return start ? fromUtc(start) : null;
}

type Span = {
  repeat: Repeat | null;
  allDay: boolean;
  startDate: string;
  startTime: string | null;
  endDate: string;
  endTime: string | null;
};

// A ocorrência precisa terminar até o início da seguinte (CA3). No dia inteiro, a data de
// fim é inclusiva; com hora, o fim pode ser exatamente o início da próxima.
export function repeatSpanError(input: Span): string | null {
  if (!input.repeat) return null;
  const nextStart = addDays(input.startDate, MIN_INTERVAL_DAYS[input.repeat]);

  if (input.allDay || !input.startTime || !input.endTime) {
    return input.endDate < nextStart ? null : REPEAT_SPAN;
  }
  return `${input.endDate}T${input.endTime}` <=
    `${nextStart}T${input.startTime}`
    ? null
    : REPEAT_SPAN;
}
