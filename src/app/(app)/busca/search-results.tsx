import { EventItem } from "@/app/(app)/eventos/event-item";
import { TaskItem } from "@/app/(app)/tarefas/task-item";
import type { SearchResults as Results } from "@/app/actions/search";
import type { CalendarEvent } from "@/lib/events/types";
import type { TaskList } from "@/lib/lists/types";
import type { Task } from "@/lib/tasks/types";

export const SEARCH_HINT = "Digite um texto para buscar tarefas e eventos.";

export function nothingFound(query: string) {
  return `Nada encontrado para “${query}”.`;
}

type SearchResultsProps = {
  // null: sem texto para buscar.
  results: Results | null;
  today: string;
  // Hora de agora ("HH:MM"), do mesmo instante que `today`, para o chip das tarefas (#150).
  nowTime: string;
  lists?: TaskList[];
  allDayTime?: string | null;
};

// Resultados da busca (SPEC-72): tarefas abertas, eventos de hoje em diante e, por último,
// as concluídas e os passados. As linhas são as de /tarefas e /eventos, com as mesmas ações.
// Uma seção sem item não aparece.
export function SearchResults({
  results,
  today,
  nowTime,
  lists = [],
  allDayTime = null,
}: SearchResultsProps) {
  if (!results) return <p className="text-muted-foreground">{SEARCH_HINT}</p>;

  const { tasks, events } = results;
  const total =
    tasks.open.length +
    tasks.completed.length +
    events.upcoming.length +
    events.past.length;
  if (total === 0) {
    return (
      <p className="text-muted-foreground">{nothingFound(results.query)}</p>
    );
  }

  const row = { today, nowTime, lists, allDayTime };
  return (
    <div className="space-y-6">
      <Section title="Tarefas" tasks={tasks.open} events={[]} {...row} />
      <Section title="Eventos" tasks={[]} events={events.upcoming} {...row} />
      <Section
        title="Concluídas e passados"
        tasks={tasks.completed}
        events={events.past}
        {...row}
      />
    </div>
  );
}

function Section({
  title,
  tasks,
  events,
  today,
  nowTime,
  lists,
  allDayTime,
}: {
  title: string;
  tasks: Task[];
  events: CalendarEvent[];
  today: string;
  nowTime: string;
  lists: TaskList[];
  allDayTime: string | null;
}) {
  if (tasks.length + events.length === 0) return null;
  return (
    <section aria-label={title} className="space-y-3">
      <h2 className="text-lg font-bold">{title}</h2>
      <ul className="space-y-2">
        {tasks.map((task) => (
          <TaskItem
            key={`task-${task.id}`}
            task={task}
            today={today}
            nowTime={nowTime}
            lists={lists}
            allDayTime={allDayTime}
          />
        ))}
        {events.map((event) => (
          <EventItem
            key={`event-${event.id}`}
            event={event}
            today={today}
            allDayTime={allDayTime}
          />
        ))}
      </ul>
    </section>
  );
}
