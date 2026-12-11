import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { SearchResults as Results } from "@/app/actions/search";
import type { CalendarEvent } from "@/lib/events/types";
import type { Task } from "@/lib/tasks/types";

import { SEARCH_HINT, SearchResults, nothingFound } from "./search-results";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/app/actions/tasks", () => ({
  createTask: vi.fn(),
  updateTask: vi.fn(),
  completeTask: vi.fn(),
  reopenTask: vi.fn(),
  deleteTask: vi.fn(),
}));
vi.mock("@/app/actions/events", () => ({
  createEvent: vi.fn(),
  updateEvent: vi.fn(),
  deleteEvent: vi.fn(),
  updateEventOccurrence: vi.fn(),
  deleteEventOccurrence: vi.fn(),
}));

const TODAY = "2026-11-10";
// 00:00: nenhuma tarefa de hoje com hora está vencida, salvo nos testes da #150.
const NOW_TIME = "00:00";

function someTask(id: string, title: string, completed = false): Task {
  return {
    id,
    title,
    description: null,
    dueDate: null,
    dueTime: null,
    listId: null,
    repeat: null,
    repeatUntil: null,
    completedAt: completed ? new Date("2026-11-09T10:00:00Z") : null,
    reminders: [],
    createdAt: new Date("2026-11-01T10:00:00Z"),
    updatedAt: new Date("2026-11-01T10:00:00Z"),
  };
}

function someEvent(id: string, title: string, date: string): CalendarEvent {
  return {
    id,
    title,
    description: null,
    location: null,
    allDay: true,
    startDate: date,
    startTime: null,
    endDate: date,
    endTime: null,
    repeat: null,
    repeatUntil: null,
    occurrenceDate: date,
    reminders: [],
    createdAt: new Date("2026-11-01T10:00:00Z"),
    updatedAt: new Date("2026-11-01T10:00:00Z"),
  };
}

function results(overrides: Partial<Results> = {}): Results {
  return {
    query: "reuniao",
    tasks: { open: [], completed: [] },
    events: { upcoming: [], past: [] },
    ...overrides,
  };
}

function sectionTitles() {
  return screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
}

// SPEC-72, CA5.
describe("SearchResults", () => {
  it("sem texto, mostra a orientação", () => {
    render(<SearchResults results={null} today={TODAY} nowTime={NOW_TIME} />);

    expect(screen.getByText(SEARCH_HINT)).toBeInTheDocument();
    expect(screen.queryAllByRole("heading")).toHaveLength(0);
  });

  it("sem resultado, mostra o Nada encontrado com o texto", () => {
    render(
      <SearchResults results={results()} today={TODAY} nowTime={NOW_TIME} />,
    );

    expect(screen.getByText(nothingFound("reuniao"))).toBeInTheDocument();
    expect(nothingFound("reuniao")).toBe("Nada encontrado para “reuniao”.");
  });

  it("mostra as seções na ordem, com os itens de cada uma", () => {
    render(
      <SearchResults
        results={results({
          tasks: {
            open: [someTask("t1", "Reunião aberta")],
            completed: [someTask("t2", "Reunião feita", true)],
          },
          events: {
            upcoming: [someEvent("e1", "Reunião futura", "2026-11-20")],
            past: [someEvent("e2", "Reunião passada", "2026-11-01")],
          },
        })}
        today={TODAY}
        nowTime={NOW_TIME}
      />,
    );

    expect(sectionTitles()).toEqual([
      "Tarefas",
      "Eventos",
      "Concluídas e passados",
    ]);
    // #172, CA6: a busca não mostra quando a tarefa foi concluída.
    expect(screen.queryByText(/^concluída (em|hoje)/)).not.toBeInTheDocument();
    const done = screen.getByRole("region", { name: "Concluídas e passados" });
    expect(
      within(done)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual([
      expect.stringContaining("Reunião feita"),
      expect.stringContaining("Reunião passada"),
    ]);
    expect(
      within(screen.getByRole("region", { name: "Tarefas" })).getByText(
        "Reunião aberta",
      ),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("region", { name: "Eventos" })).getByText(
        "Reunião futura",
      ),
    ).toBeInTheDocument();
  });

  // Spec curta da #94, CA4: títulos de seção em peso 700, pela tipografia do docs/design.md.
  it("os títulos das seções usam peso 700", () => {
    render(
      <SearchResults
        results={results({
          tasks: { open: [someTask("t1", "Reunião aberta")], completed: [] },
          events: { upcoming: [], past: [] },
        })}
        today={TODAY}
        nowTime={NOW_TIME}
      />,
    );

    const heading = screen.getByRole("heading", { level: 2, name: "Tarefas" });
    expect(heading).toHaveClass("font-bold");
    expect(heading).not.toHaveClass("font-medium");
  });

  it("não mostra as seções vazias", () => {
    render(
      <SearchResults
        results={results({
          events: {
            upcoming: [],
            past: [someEvent("e2", "Reunião passada", "2026-11-01")],
          },
        })}
        today={TODAY}
        nowTime={NOW_TIME}
      />,
    );

    expect(sectionTitles()).toEqual(["Concluídas e passados"]);
  });
});

// #150, CA6 e CA10: a busca usa o mesmo item de /tarefas e herda o destaque.
describe("SearchResults e o vencimento pela hora (#150)", () => {
  it("marca como Atrasada a tarefa de hoje com a hora já passada", () => {
    render(
      <SearchResults
        results={results({
          tasks: {
            open: [
              {
                ...someTask("t1", "Reunião vencida"),
                dueDate: TODAY,
                dueTime: "09:30",
              },
              {
                ...someTask("t2", "Reunião por vir"),
                dueDate: TODAY,
                dueTime: "15:00",
              },
            ],
            completed: [],
          },
        })}
        today={TODAY}
        nowTime="10:00"
      />,
    );

    const [overdue, upcoming] = screen.getAllByRole("listitem");
    const overdueChip = overdue.querySelector('[data-slot="due-chip"]');
    expect(overdueChip).toHaveAttribute("data-status", "overdue");
    expect(within(overdue).getByText("Atrasada")).toBeInTheDocument();
    expect(overdueChip).toHaveTextContent("09:30");

    const upcomingChip = upcoming.querySelector('[data-slot="due-chip"]');
    expect(upcomingChip).toHaveAttribute("data-status", "today");
    expect(within(upcoming).getByText("Hoje")).toBeInTheDocument();
    expect(within(upcoming).queryByText("Atrasada")).not.toBeInTheDocument();
  });
});
