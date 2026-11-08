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

// Dia 1 do mês da data.
export function monthStart(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

// Dia 1 do mês `months` meses depois (ou antes) do mês da data. Partir sempre do dia 1
// evita que 31/01 + 1 mês caia em março.
export function addMonths(date: string, months: number): string {
  const value = toDate(monthStart(date));
  value.setUTCMonth(value.getUTCMonth() + months);
  return toString(value);
}

// Grade do mês (SPEC-52): o dia 1, a segunda-feira da primeira semana e o domingo da
// última, com as semanas completas que contêm algum dia do mês (de 4 a 6).
export function monthGrid(date: string): {
  month: string;
  start: string;
  end: string;
} {
  const month = monthStart(date);
  const lastDay = addDays(addMonths(month, 1), -1);
  return {
    month,
    start: weekStart(month),
    end: addDays(weekStart(lastDay), 6),
  };
}
