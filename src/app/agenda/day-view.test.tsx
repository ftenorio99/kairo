import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { DayAgenda } from "@/lib/agenda/types";
import type { Task } from "@/lib/tasks/types";

import { DayView } from "./day-view";
import { someEvent, someTask } from "./fixtures";

vi.mock("@/app/actions/tasks", () => ({
  completeTask: vi.fn(),
  reopenTask: vi.fn(),
}));

const TODAY = "2026-11-10";

function agenda(overrides: Partial<DayAgenda> = {}): DayAgenda {
  return {
    today: TODAY,
    nowTime: "12:00",
    day: { date: TODAY, items: [], progress: { completed: 0, total: 0 } },
    overdue: [],
    ...overrides,
  };
}

function link(name: string) {
  return screen.getByRole("link", { name });
}

describe("DayView", () => {
  it("mostra o título de hoje em h1, a navegação temporal e o seletor de visão", () => {
    render(<DayView agenda={agenda()} />);

    const heading = screen.getByRole("heading", {
      level: 1,
      name: "Hoje · ter., 10 de nov.",
    });
    expect(heading).toHaveClass(
      "text-3xl",
      "font-extrabold",
      "tracking-[-0.025em]",
    );
    expect(link("Dia anterior")).toHaveAttribute("href", "/?dia=2026-11-09");
    expect(link("Hoje")).toHaveAttribute("href", "/");
    expect(link("Próximo dia")).toHaveAttribute("href", "/?dia=2026-11-11");

    const switcher = screen.getByRole("navigation", {
      name: "Visão da agenda",
    });
    expect(within(switcher).getByRole("link", { name: "Dia" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(
      within(switcher).getByRole("link", { name: "Semana" }),
    ).toHaveAttribute("href", "/semana?dia=2026-11-10");
    expect(within(switcher).getByRole("link", { name: "Mês" })).toHaveAttribute(
      "href",
      "/mes?dia=2026-11-10",
    );
  });

  it("mostra só a data num dia que não é hoje", () => {
    render(
      <DayView
        agenda={agenda({
          day: {
            date: "2026-11-13",
            items: [],
            progress: { completed: 0, total: 0 },
          },
        })}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "sex., 13 de nov." }),
    ).toBeInTheDocument();
  });

  it("mostra 'Nada para este dia.' e esconde o progresso num dia vazio", () => {
    render(<DayView agenda={agenda()} />);

    expect(screen.getByText("Nada para este dia.")).toBeInTheDocument();
    expect(screen.queryByText(/concluíd/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Atrasadas" }),
    ).not.toBeInTheDocument();
  });

  it("mostra os itens na ordem recebida e o progresso", () => {
    render(
      <DayView
        agenda={agenda({
          day: {
            date: TODAY,
            items: [
              {
                kind: "event",
                key: "event:e1",
                event: someEvent(),
                timeLabel: "09:00–10:00",
                durationLabel: "1h",
              },
              {
                kind: "task",
                key: "task:t1",
                task: someTask({ completedAt: new Date() }),
                timeLabel: "11:00",
              },
            ],
            progress: { completed: 1, total: 3 },
          },
        })}
      />,
    );

    const items = within(
      screen.getByRole("region", { name: "Itens do dia" }),
    ).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringContaining("Dentista"),
      expect.stringContaining("Pagar a conta"),
    ]);
    expect(screen.getByText("1 de 3 tarefas concluídas")).toBeInTheDocument();
  });

  it("SPEC-142 CA5: o evento com hora mostra a duração em Itens do dia", () => {
    render(
      <DayView
        agenda={agenda({
          day: {
            date: TODAY,
            items: [
              {
                kind: "event",
                key: "event:e1",
                event: someEvent({ startTime: "09:30", endTime: "10:30" }),
                timeLabel: "09:30–10:30",
                durationLabel: "1h",
              },
            ],
            progress: { completed: 0, total: 0 },
          },
        })}
      />,
    );

    const list = screen.getByRole("region", { name: "Itens do dia" });
    const duration = list.querySelector('[data-slot="duration"]');
    expect(duration).toHaveTextContent("Duração: 1h");
    expect(list.querySelector('[data-slot="time-cell"]')).toContainElement(
      duration as HTMLElement,
    );
  });

  it('SPEC-93 CA3: mostra as atrasadas com o chip "Vencida" e a data do vencimento', () => {
    render(
      <DayView
        agenda={agenda({
          overdue: [
            someTask({ id: "a", title: "Pagar boleto", dueDate: "2026-11-06" }),
          ],
        })}
      />,
    );

    const overdue = screen.getByRole("region", { name: "Atrasadas" });
    expect(
      within(overdue).getByRole("heading", { name: "Atrasadas (1)" }),
    ).toBeInTheDocument();
    expect(within(overdue).getByText("Pagar boleto")).toBeInTheDocument();
    const chip = overdue.querySelector('[data-slot="due-chip"]');
    expect(chip).toHaveTextContent("Vencida");
    expect(chip).toHaveTextContent("sex., 6 de nov.");
    expect(chip).toHaveClass("text-warning", "border-warning");
  });

  function dayWith(date: string, tasks: Task[]) {
    return agenda({
      day: {
        date,
        items: tasks.map((task) => ({
          kind: "task" as const,
          key: `task:${task.id}`,
          task,
          timeLabel: task.dueTime,
        })),
        progress: { completed: 0, total: tasks.length },
      },
    });
  }

  function row(title: string) {
    return screen.getByText(title).closest("li") as HTMLElement;
  }

  it('SPEC-149 CA7: nos itens do dia, só a tarefa vencida leva o chip "Vencida"', () => {
    const day = dayWith(TODAY, [
      someTask({ id: "a", title: "Passou", dueDate: TODAY, dueTime: "11:59" }),
      someTask({ id: "b", title: "Agora", dueDate: TODAY, dueTime: "12:00" }),
      someTask({ id: "c", title: "Sem hora", dueDate: TODAY, dueTime: null }),
    ]);
    day.day.items.push({
      kind: "event",
      key: "event:1",
      event: someEvent({ title: "Reunião" }),
      timeLabel: "09:00",
      durationLabel: null,
    });
    render(<DayView agenda={day} />);

    const chip = row("Passou").querySelector('[data-slot="due-chip"]');
    expect(chip).toHaveTextContent(/^Vencida$/);
    expect(chip).toHaveClass("text-warning", "border-warning");
    for (const title of ["Agora", "Sem hora", "Reunião"]) {
      expect(within(row(title)).queryByText("Vencida")).not.toBeInTheDocument();
    }
  });

  it("SPEC-149 CA7: num dia passado, a tarefa aberta também é destacada", () => {
    render(
      <DayView
        agenda={dayWith("2026-11-06", [
          someTask({ id: "a", title: "Antiga", dueDate: "2026-11-06" }),
        ])}
      />,
    );

    expect(within(row("Antiga")).getByText("Vencida")).toBeInTheDocument();
  });

  it("SPEC-149 CA4: a tarefa concluída não leva o chip nos itens do dia", () => {
    render(
      <DayView
        agenda={dayWith("2026-11-06", [
          someTask({
            id: "a",
            title: "Feita",
            dueDate: "2026-11-06",
            completedAt: new Date("2026-11-06T12:00:00Z"),
          }),
        ])}
      />,
    );

    expect(screen.queryByText("Vencida")).not.toBeInTheDocument();
  });
});
