// Datas locais "AAAA-MM-DD" (America/Sao_Paulo), tratadas em UTC para não mudarem de
// dia pelo fuso de quem roda o código (o mesmo cuidado de src/lib/tasks/format.ts).

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function toDate(date: string) {
  return new Date(`${date}T00:00:00Z`);
}

function toString(value: Date) {
  return value.toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  const value = toDate(date);
  value.setUTCDate(value.getUTCDate() + days);
  return toString(value);
}

// Segunda-feira da semana da data: a semana vai de segunda a domingo (triagem da #17).
export function weekStart(date: string): string {
  const weekday = toDate(date).getUTCDay(); // 0 = domingo
  const sinceMonday = (weekday + 6) % 7;
  return addDays(date, -sinceMonday);
}

// Todas as datas de `from` a `to`, inclusive.
export function daysBetween(from: string, to: string): string[] {
  const days: string[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
}

// A data do endereço (?dia=), se for uma AAAA-MM-DD que existe no calendário; senão, hoje.
export function parseDay(value: unknown, today: string): string {
  if (typeof value !== "string" || !DATE_PATTERN.test(value)) return today;
  const parsed = toDate(value);
  if (Number.isNaN(parsed.getTime()) || toString(parsed) !== value)
    return today;
  return value;
}
