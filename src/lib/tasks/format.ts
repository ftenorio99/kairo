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

// "Agora" em America/Sao_Paulo: a data ("AAAA-MM-DD") e a hora ("HH:MM", 24 h).
export type SaoPauloNow = { date: string; time: string };

// Situação do vencimento de uma tarefa (SPEC-92; #150). Vencida se a data já passou ou, no
// dia de hoje, se a hora é anterior ao minuto de agora (09:30 vence às 09:31). Uma tarefa de
// hoje sem hora continua "today" e só vence no dia seguinte; isso substitui o CA8 da SPEC-92,
// em que a de hoje com a hora já passada continuava "today". As horas "HH:MM" se comparam
// como texto. Concluída não tem urgência, e sem data não há o que mostrar.
export function dueStatus(
  dueDate: string | null,
  dueTime: string | null,
  now: SaoPauloNow,
  completed: boolean,
): DueStatus | null {
  if (!dueDate) return null;
  if (completed) return "upcoming";
  if (dueDate < now.date) return "overdue";
  if (dueDate === now.date) {
    return dueTime !== null && dueTime < now.time ? "overdue" : "today";
  }
  return "upcoming";
}

// Data de hoje em America/Sao_Paulo, no formato "AAAA-MM-DD" (o en-CA usa essa ordem).
export function todayInSaoPaulo(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
  }).format(now);
}

const saoPauloParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

// Data e hora de agora em America/Sao_Paulo, tiradas do mesmo instante, para a data e a hora
// não discordarem na virada do dia (#150, CA5).
export function nowInSaoPaulo(now: Date = new Date()): SaoPauloNow {
  const parts = Object.fromEntries(
    saoPauloParts.formatToParts(now).map((part) => [part.type, part.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  };
}

// Quando a tarefa foi criada, em America/Sao_Paulo (#160). Ex.: "criada em 11/12 às 10:20".
// O ano só aparece quando difere do ano de `today`.
export function formatCreatedAt(createdAt: Date, today: string): string {
  const { date, time } = nowInSaoPaulo(createdAt);
  const [year, month, day] = date.split("-");
  const yearSuffix = year === today.slice(0, 4) ? "" : `/${year}`;

  return `criada em ${day}/${month}${yearSuffix} às ${time}`;
}

// Quando a tarefa foi concluída, pelo dia de America/Sao_Paulo (#172). Ex.: "concluída em
// 10/12" ou "concluída hoje". O ano só aparece quando difere do ano de `today`.
export function formatCompletedAt(completedAt: Date, today: string): string {
  const { date } = nowInSaoPaulo(completedAt);
  if (date === today) return "concluída hoje";

  const [year, month, day] = date.split("-");
  const yearSuffix = year === today.slice(0, 4) ? "" : `/${year}`;

  return `concluída em ${day}/${month}${yearSuffix}`;
}
