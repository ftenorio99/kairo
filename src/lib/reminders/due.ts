import { addDays } from "@/lib/agenda/dates";

// Instante de disparo de um lembrete (SPEC-26, CA4). As datas e horas do item são locais,
// sem fuso (ADR 0006): aqui viram instantes de America/Sao_Paulo, sem depender do fuso de
// quem roda o código.

export const TIME_ZONE = "America/Sao_Paulo";

const zoneFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

// Diferença, em ms, entre a hora de parede de São Paulo e o UTC naquele instante.
function zoneOffsetMs(instant: number): number {
  const parts = Object.fromEntries(
    zoneFormat
      .formatToParts(new Date(instant))
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, Number(part.value)]),
  );
  const wall = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return wall - Math.floor(instant / 1000) * 1000;
}

// "AAAA-MM-DD" + "HH:MM" locais de São Paulo → instante. A segunda passada acerta o
// deslocamento se ele mudar entre o palpite e o resultado (horário de verão).
export function localToInstant(date: string, time: string): Date {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const wall = Date.UTC(year, month - 1, day, hour, minute);

  const first = wall - zoneOffsetMs(wall);
  const second = wall - zoneOffsetMs(first);
  return new Date(second);
}

export type DueInput = {
  // Início do evento ou vencimento da tarefa, local.
  date: string;
  time: string | null;
  // Antecedência em minutos; null é "no dia anterior".
  offsetMinutes: number | null;
  // Horário dos Ajustes para o "no dia anterior" ("HH:MM"), ou null se não configurado.
  allDayTime: string | null;
};

// Instante do disparo, ou null quando o lembrete não dispara: item sem hora sem horário nos
// Ajustes, ou lembrete incompatível com o horário do item.
export function computeDueAt({
  date,
  time,
  offsetMinutes,
  allDayTime,
}: DueInput): Date | null {
  if (time) {
    if (offsetMinutes === null) return null;
    const start = localToInstant(date, time.slice(0, 5));
    return new Date(start.getTime() - offsetMinutes * 60_000);
  }

  if (offsetMinutes !== null || !allDayTime) return null;
  return localToInstant(addDays(date, -1), allDayTime.slice(0, 5));
}
