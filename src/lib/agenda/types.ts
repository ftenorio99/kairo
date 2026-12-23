import type { CalendarEvent } from "@/lib/events/types";
import type { Task } from "@/lib/tasks/types";

// Um item da agenda num dia. A key ("task:<id>:<data>" ou "event:<id>:<ocorrência>:<data>")
// é única por dia, porque um evento de vários dias aparece em cada dia que ocupa e duas
// ocorrências de uma série podem dividir o mesmo dia.
// No evento, `durationLabel` é a duração total ("1h30"), igual em todos os dias; null no
// dia inteiro (SPEC-142).
export type AgendaItem =
  | {
      kind: "event";
      key: string;
      event: CalendarEvent;
      timeLabel: string;
      durationLabel: string | null;
    }
  | { kind: "task"; key: string; task: Task; timeLabel: string | null };

export type AgendaDay = {
  date: string;
  items: AgendaItem[];
  // Tarefas com vencimento no dia: concluídas e total. Eventos não contam.
  progress: { completed: number; total: number };
};

export type DayAgenda = {
  // "Hoje" usado no filtro, calculado uma vez no servidor (America/Sao_Paulo).
  today: string;
  // Hora de agora ("HH:MM"), do mesmo instante que `today`: no dia de hoje, a tarefa com a
  // hora já passada ganha o chip "Atrasada" (#150).
  nowTime: string;
  day: AgendaDay;
  // Só preenchido quando o dia é hoje.
  overdue: Task[];
  // Tarefas concluídas hoje, pela data da conclusão e com qualquer vencimento (#158).
  // 0 quando o dia não é hoje.
  completedToday: number;
  // Tarefas concluídas na semana de hoje (segunda a domingo), pela data da conclusão (#187).
  // 0 quando o dia não é hoje; a tela só mostra o texto em hoje.
  completedThisWeek: number;
};

export type MonthAgenda = {
  today: string;
  // Data em foco (o `?dia=` validado, ou hoje quando ausente/inválida), preservada pelo
  // seletor de visão (#219).
  focusDate: string;
  // Dia 1 do mês mostrado.
  month: string;
  // Segunda-feira da primeira semana da grade.
  start: string;
  // Todos os dias da grade, de start ao domingo da última semana.
  days: AgendaDay[];
};

export type WeekAgenda = {
  today: string;
  // Data em foco (o `?dia=` validado, ou hoje quando ausente/inválida), preservada pelo
  // seletor de visão (#219).
  focusDate: string;
  // Segunda-feira da semana.
  start: string;
  days: AgendaDay[];
};
