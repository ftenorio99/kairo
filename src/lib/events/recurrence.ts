import { RRule, RRuleSet, type Frequency } from "rrule";

import { addDays } from "@/lib/agenda/dates";

import type { EventException, Repeat } from "./types";

// Recorrência dos eventos (F7, SPEC-49, ADR 0012). Único módulo que conhece a rrule.
// As exceções da série (SPEC-50, ADR 0013) entram como EXDATE de um RRuleSet; as editadas
// voltam a partir das próprias linhas, com o occurrenceDate original.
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

// A regra com as datas excluídas (EXDATE), que a biblioteca pula no between, no after e
// no before.
function ruleSet(event: Recurring & { repeat: Repeat }, excluded: string[]) {
  const set = new RRuleSet();
  set.rrule(rule(event));
  for (const date of excluded) set.exdate(toUtc(date));
  return set;
}

// A data é uma ocorrência da regra (até o Até), sem olhar as exceções.
function inRule(event: Recurring & { repeat: Repeat }, date: string) {
  return rule(event).between(toUtc(date), toUtc(date), true).length > 0;
}

function cancelledDates(exceptions: EventException[]) {
  return exceptions
    .filter((exception) => exception.cancelled)
    .map((exception) => exception.occurrenceDate);
}

// A ocorrência editada: os campos da exceção sobre a série, com a data original.
function edited<T extends Recurring>(
  event: T,
  exception: EventException,
): Occurrence<T> {
  return {
    ...event,
    title: exception.title,
    description: exception.description,
    location: exception.location,
    allDay: exception.allDay,
    startDate: exception.startDate!,
    startTime: exception.startTime,
    endDate: exception.endDate!,
    endTime: exception.endTime,
    occurrenceDate: exception.occurrenceDate,
  };
}

// A data é uma ocorrência válida da série: da regra, até o Até, e não cancelada. Uma
// ocorrência editada continua valendo. Num evento sem repetição, só a data de início.
export function isOccurrence(
  event: Recurring,
  date: string,
  exceptions: EventException[] = [],
): boolean {
  if (!event.repeat) return date === event.startDate;
  if (!inRule({ ...event, repeat: event.repeat }, date)) return false;
  return !exceptions.some(
    (exception) => exception.cancelled && exception.occurrenceDate === date,
  );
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

// Ocorrência que pode estar cancelada ("só este"): cancelledAt é o updatedAt da exceção
// que a cancelou, ou null na ocorrência ativa. Só a API de leitura pede (SPEC-80).
export type CancellableOccurrence<T extends Recurring> = Occurrence<T> & {
  cancelledAt: Date | null;
};

// Ocorrências que ocupam algum dia entre `from` e `to`, inclusive, pela sobreposição do
// ADR 0006. Um evento sem repetição volta como ocorrência única, se ocupar o intervalo.
// Numa série, as datas com exceção saem da regra; as editadas voltam com os próprios
// campos e datas (mesmo movidas de outra data para dentro do intervalo), e uma exceção
// cuja data não é mais da regra é ignorada. Com `includeCancelled`, as datas canceladas
// que são da regra voltam também, com o cancelledAt preenchido (SPEC-80); as telas e o
// agendador não pedem isso.
export function expandOccurrences<T extends Recurring>(
  event: T,
  from: string,
  to: string,
  exceptions?: EventException[],
): Occurrence<T>[];
export function expandOccurrences<T extends Recurring>(
  event: T,
  from: string,
  to: string,
  exceptions: EventException[],
  options: { includeCancelled: true },
): CancellableOccurrence<T>[];
export function expandOccurrences<T extends Recurring>(
  event: T,
  from: string,
  to: string,
  exceptions: EventException[] = [],
  options: { includeCancelled?: boolean } = {},
): Occurrence<T>[] | CancellableOccurrence<T>[] {
  const active = activeOccurrences(event, from, to, exceptions);
  if (!options.includeCancelled) return active;
  if (!event.repeat) return active.map(withCancelledAt(null));
  const series = { ...event, repeat: event.repeat };
  const cancelled = exceptions
    .filter(
      (exception) =>
        exception.cancelled && inRule(series, exception.occurrenceDate),
    )
    .map((exception) => ({
      ...occurrenceAt(event, exception.occurrenceDate),
      cancelledAt: exception.updatedAt,
    }))
    .filter(
      (occurrence) => occurrence.startDate <= to && occurrence.endDate >= from,
    );
  return [...active.map(withCancelledAt(null)), ...cancelled].sort((a, b) =>
    a.startDate.localeCompare(b.startDate),
  );
}

function withCancelledAt(cancelledAt: Date | null) {
  return <T extends Recurring>(
    occurrence: Occurrence<T>,
  ): CancellableOccurrence<T> => ({ ...occurrence, cancelledAt });
}

function activeOccurrences<T extends Recurring>(
  event: T,
  from: string,
  to: string,
  exceptions: EventException[],
): Occurrence<T>[] {
  if (!event.repeat) {
    return event.startDate <= to && event.endDate >= from
      ? [{ ...event, occurrenceDate: event.startDate }]
      : [];
  }
  const series = { ...event, repeat: event.repeat };

  // Uma ocorrência que começou até `duração` dias antes de `from` ainda o ocupa.
  const duration = daysBetween(event.startDate, event.endDate);
  const starts = ruleSet(
    series,
    exceptions.map((exception) => exception.occurrenceDate),
  ).between(toUtc(addDays(from, -duration)), toUtc(to), true);
  const fromRule = starts.map((start) => occurrenceAt(event, fromUtc(start)));

  const fromExceptions = exceptions
    .filter(
      (exception) =>
        !exception.cancelled && inRule(series, exception.occurrenceDate),
    )
    .map((exception) => edited(event, exception));

  return [...fromRule, ...fromExceptions]
    .filter(
      (occurrence) => occurrence.startDate <= to && occurrence.endDate >= from,
    )
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
}

// Primeira ocorrência que termina em `today` ou depois (a em andamento conta), ou null.
// As datas canceladas são puladas (SPEC-50, CA11); a data de uma editada conta pela regra.
export function nextOccurrence<T extends Recurring>(
  event: T,
  today: string,
  exceptions: EventException[] = [],
): Occurrence<T> | null {
  if (!event.repeat) {
    return event.endDate >= today
      ? { ...event, occurrenceDate: event.startDate }
      : null;
  }
  const duration = daysBetween(event.startDate, event.endDate);
  const start = ruleSet(
    { ...event, repeat: event.repeat },
    cancelledDates(exceptions),
  ).after(toUtc(addDays(today, -duration)), true);
  return start ? occurrenceAt(event, fromUtc(start)) : null;
}

// Última ocorrência da série, sem as canceladas, ou null na série sem fim.
export function lastOccurrence<T extends Recurring>(
  event: T,
  exceptions: EventException[] = [],
): Occurrence<T> | null {
  if (!event.repeat) return { ...event, occurrenceDate: event.startDate };
  if (!event.repeatUntil) return null;
  const start = ruleSet(
    { ...event, repeat: event.repeat },
    cancelledDates(exceptions),
  ).before(toUtc(event.repeatUntil), true);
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

// Datas futuras de uma tarefa recorrente aberta dentro de [from, to], inclusive (SPEC-80):
// as da regra que parte de `due`, depois de `due`, não antes de `today` e até o Até. É a
// mesma conta do nextRepeatDate, repetida: a primeira data, quando cai no intervalo, é a
// que a próxima tarefa vai ter ao concluir a atual.
export function repeatDatesBetween(
  rule: { repeat: Repeat; repeatUntil: string | null },
  due: string,
  today: string,
  from: string,
  to: string,
): string[] {
  const dayAfterDue = addDays(due, 1);
  const start = [dayAfterDue, today, from].reduce((a, b) => (a > b ? a : b));
  if (start > to) return [];
  return new RRule({
    freq: FREQUENCY[rule.repeat],
    dtstart: toUtc(due),
    until: rule.repeatUntil ? toUtc(rule.repeatUntil) : null,
  })
    .between(toUtc(start), toUtc(to), true)
    .map(fromUtc);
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
