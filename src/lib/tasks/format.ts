// A data de vencimento é local ("AAAA-MM-DD"). Lida e formatada em UTC, ela não muda
// de dia, e o servidor e o navegador chegam ao mesmo texto.
const dayFormat = new Intl.DateTimeFormat("pt-BR", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

const dayWithYearFormat = new Intl.DateTimeFormat("pt-BR", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

// Ex.: "sex., 10 de nov., 09:30". O ano só aparece quando difere do ano de `today`.
export function formatDue(
  dueDate: string | null,
  dueTime: string | null,
  today: string,
): string | null {
  if (!dueDate) return null;

  const date = new Date(`${dueDate}T00:00:00Z`);
  const sameYear = dueDate.slice(0, 4) === today.slice(0, 4);
  const day = (sameYear ? dayFormat : dayWithYearFormat).format(date);

  return dueTime ? `${day}, ${dueTime}` : day;
}

export type DueStatus = "overdue" | "today" | "upcoming";

// Situação do vencimento de uma tarefa (SPEC-92, #151). Está vencida a tarefa cuja data já
// passou ou que é de hoje com a hora já passada; a de hoje sem hora só vence amanhã.
// `today` e `nowTime` ("HH:MM") são o momento atual em America/Sao_Paulo.
// Concluída não tem urgência, e sem data não há o que mostrar.
export function dueStatus(
  dueDate: string | null,
  dueTime: string | null,
  today: string,
  nowTime: string,
  completed: boolean,
): DueStatus | null {
  if (!dueDate) return null;
  if (completed) return "upcoming";
  if (dueDate < today) return "overdue";
  if (dueDate > today) return "upcoming";
  return dueTime && dueTime < nowTime ? "overdue" : "today";
}

// Data de hoje em America/Sao_Paulo, no formato "AAAA-MM-DD" (o en-CA usa essa ordem).
export function todayInSaoPaulo(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
  }).format(now);
}

// Hora atual em America/Sao_Paulo, no formato "HH:MM" (de "00:00" a "23:59").
export function timeInSaoPaulo(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(now);
}
