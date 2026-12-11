import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { DayAgenda } from "@/lib/agenda/types";

import { DayView } from "./day-view";
import { someEvent, someTask } from "./fixtures";

vi.mock("@/app/actions/tasks", () => ({
  completeTask: vi.fn(),
  reopenTask: vi.fn(),
}));

const TODAY = "2026-11-10";
// 00:00: nenhuma tarefa de hoje com hora está vencida, salvo nos testes da #150.
const NOW_TIME = "00:00";

function agenda(overrides: Partial<DayAgenda> = {}): DayAgenda {
  return {
    today: TODAY,
    nowTime: NOW_TIME,
    day: { date: TODAY, items: [], progress: { completed: 0, total: 0 } },
    overdue: [],
    completedToday: 0,
    completedThisWeek: 0,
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
    expect(screen.queryByText(/tarefas? concluídas?/)).not.toBeInTheDocument();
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

  it('SPEC-93 CA3: mostra as atrasadas com o chip "Atrasada" e a data do vencimento', () => {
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
    expect(chip).toHaveTextContent("Atrasada");
    expect(chip).toHaveTextContent("sex., 6 de nov.");
    expect(chip).toHaveClass("text-warning", "border-warning");
  });

  // #150: o destaque das vencidas na lista "Itens do dia".
  describe("vencidas em Itens do dia (#150)", () => {
    function chipOf(item: HTMLElement) {
      return item.querySelector<HTMLElement>('[data-slot="due-chip"]');
    }

    function dayItems() {
      return within(
        screen.getByRole("region", { name: "Itens do dia" }),
      ).getAllByRole("listitem");
    }

    it("CA7: hoje, a tarefa com a hora passada ganha o chip no lugar e não vai para Atrasadas", () => {
      render(
        <DayView
          agenda={agenda({
            nowTime: "10:00",
            day: {
              date: TODAY,
              items: [
                {
                  kind: "task",
                  key: "task:v",
                  task: someTask({
                    id: "v",
                    title: "Ligar para o banco",
                    dueTime: "09:30",
                  }),
                  timeLabel: "09:30",
                },
                {
                  kind: "task",
                  key: "task:f",
                  task: someTask({
                    id: "f",
                    title: "Buscar encomenda",
                    dueTime: "11:00",
                  }),
                  timeLabel: "11:00",
                },
              ],
              progress: { completed: 0, total: 2 },
            },
            overdue: [
              someTask({
                id: "a",
                title: "Pagar boleto",
                dueDate: "2026-11-06",
              }),
            ],
          })}
        />,
      );

      const [due, upcoming] = dayItems();
      expect(chipOf(due)).toHaveAttribute("data-status", "overdue");
      expect(chipOf(due)).toHaveTextContent("Atrasada");
      expect(chipOf(due)).toHaveTextContent("ter., 10 de nov., 09:30");
      expect(chipOf(upcoming)).toBeNull();

      const overdue = screen.getByRole("region", { name: "Atrasadas" });
      expect(
        within(overdue).getByRole("heading", { name: "Atrasadas (1)" }),
      ).toBeInTheDocument();
      expect(within(overdue).getByText("Pagar boleto")).toBeInTheDocument();
      expect(
        within(overdue).queryByText("Ligar para o banco"),
      ).not.toBeInTheDocument();
    });

    it("CA8: num dia passado, toda tarefa aberta ganha o chip, e a concluída não", () => {
      const PAST = "2026-11-08";
      render(
        <DayView
          agenda={agenda({
            nowTime: "10:00",
            day: {
              date: PAST,
              items: [
                {
                  kind: "task",
                  key: "task:s",
                  task: someTask({ id: "s", title: "Sem hora", dueDate: PAST }),
                  timeLabel: null,
                },
                {
                  kind: "task",
                  key: "task:h",
                  task: someTask({
                    id: "h",
                    title: "Com hora",
                    dueDate: PAST,
                    dueTime: "23:00",
                  }),
                  timeLabel: "23:00",
                },
                {
                  kind: "task",
                  key: "task:c",
                  task: someTask({
                    id: "c",
                    title: "Concluída",
                    dueDate: PAST,
                    completedAt: new Date(),
                  }),
                  timeLabel: null,
                },
              ],
              progress: { completed: 1, total: 3 },
            },
          })}
        />,
      );

      const [withoutTime, withTime, done] = dayItems();
      expect(chipOf(withoutTime)).toHaveAttribute("data-status", "overdue");
      expect(chipOf(withoutTime)).toHaveTextContent("Atrasada");
      expect(chipOf(withTime)).toHaveAttribute("data-status", "overdue");
      expect(chipOf(withTime)).toHaveTextContent("Atrasada");
      expect(chipOf(done)).toBeNull();
      expect(within(done).queryByText("Atrasada")).not.toBeInTheDocument();
    });

    it("CA9: as não vencidas e os eventos ficam sem chip", () => {
      render(
        <DayView
          agenda={agenda({
            nowTime: "10:00",
            day: {
              date: TODAY,
              items: [
                {
                  kind: "event",
                  key: "event:e1",
                  event: someEvent({ startTime: "08:00", endTime: "09:00" }),
                  timeLabel: "08:00–09:00",
                  durationLabel: "1h",
                },
                {
                  kind: "task",
                  key: "task:s",
                  task: someTask({ id: "s", title: "Hoje sem hora" }),
                  timeLabel: null,
                },
                {
                  kind: "task",
                  key: "task:f",
                  task: someTask({
                    id: "f",
                    title: "Hoje por vir",
                    dueTime: "10:00",
                  }),
                  timeLabel: "10:00",
                },
                {
                  kind: "task",
                  key: "task:c",
                  task: someTask({
                    id: "c",
                    title: "Concluída cedo",
                    dueTime: "07:00",
                    completedAt: new Date(),
                  }),
                  timeLabel: "07:00",
                },
              ],
              progress: { completed: 1, total: 3 },
            },
          })}
        />,
      );

      const list = screen.getByRole("region", { name: "Itens do dia" });
      expect(dayItems()).toHaveLength(4);
      expect(list.querySelector('[data-slot="due-chip"]')).toBeNull();
      expect(within(list).queryByText("Atrasada")).not.toBeInTheDocument();
    });

    it("CA9: num dia futuro, as tarefas ficam sem chip", () => {
      render(
        <DayView
          agenda={agenda({
            nowTime: "10:00",
            day: {
              date: "2026-11-13",
              items: [
                {
                  kind: "task",
                  key: "task:f",
                  task: someTask({
                    id: "f",
                    title: "Futura",
                    dueDate: "2026-11-13",
                    dueTime: "08:00",
                  }),
                  timeLabel: "08:00",
                },
              ],
              progress: { completed: 0, total: 1 },
            },
          })}
        />,
      );

      const list = screen.getByRole("region", { name: "Itens do dia" });
      expect(list.querySelector('[data-slot="due-chip"]')).toBeNull();
    });

    it("CA10: Atrasada é texto do item, lido pelo leitor de tela", () => {
      render(
        <DayView
          agenda={agenda({
            nowTime: "10:00",
            day: {
              date: TODAY,
              items: [
                {
                  kind: "task",
                  key: "task:v",
                  task: someTask({
                    id: "v",
                    title: "Ligar para o banco",
                    dueTime: "09:30",
                  }),
                  timeLabel: "09:30",
                },
              ],
              progress: { completed: 0, total: 1 },
            },
          })}
        />,
      );

      const [item] = dayItems();
      const label = within(item).getByText("Atrasada");
      expect(label).toBeVisible();
      expect(label.closest('[aria-hidden="true"]')).toBeNull();
      expect(label).not.toHaveClass("sr-only");
    });
  });
});

// #158: "N concluídas hoje" ao lado do progresso.
describe("DayView com as concluídas hoje", () => {
  function withProgress(completed: number, total: number) {
    return {
      date: TODAY,
      items: [],
      progress: { completed, total },
    };
  }

  // Textos da linha do progresso, na ordem: progresso, separador, contador.
  function progressLine(anchor: string) {
    const line = screen.getByText(anchor).parentElement!;
    return Array.from(line.children).map((child) => child.textContent);
  }

  // CA6
  it("mostra '1 concluída hoje' no singular", () => {
    render(
      <DayView
        agenda={agenda({ day: withProgress(1, 2), completedToday: 1 })}
      />,
    );

    expect(screen.getByText("1 concluída hoje")).toBeInTheDocument();
    expect(progressLine("1 concluída hoje")).toEqual([
      "1 de 2 tarefas concluídas",
      "·",
      "1 concluída hoje",
    ]);
  });

  // CA6
  it("mostra '3 concluídas hoje' na mesma linha do progresso", () => {
    render(
      <DayView
        agenda={agenda({ day: withProgress(2, 3), completedToday: 3 })}
      />,
    );

    const counter = screen.getByText("3 concluídas hoje");
    expect(counter).toHaveClass(
      "text-sm text-muted-foreground font-mono tabular-nums",
    );
    expect(progressLine("3 concluídas hoje")).toEqual([
      "2 de 3 tarefas concluídas",
      "·",
      "3 concluídas hoje",
    ]);
  });

  // CA7
  it("num dia sem tarefas com vencimento, mostra só o contador, sem o separador", () => {
    render(
      <DayView
        agenda={agenda({ day: withProgress(0, 0), completedToday: 2 })}
      />,
    );

    expect(progressLine("2 concluídas hoje")).toEqual(["2 concluídas hoje"]);
    expect(screen.queryByText(/tarefas? concluídas?$/)).not.toBeInTheDocument();
    expect(screen.queryByText("·")).not.toBeInTheDocument();
  });

  // CA8
  it("com 0 concluídas hoje, mostra só o progresso, sem o contador e sem o separador", () => {
    render(
      <DayView
        agenda={agenda({ day: withProgress(1, 3), completedToday: 0 })}
      />,
    );

    expect(progressLine("1 de 3 tarefas concluídas")).toEqual([
      "1 de 3 tarefas concluídas",
    ]);
    expect(screen.queryByText(/hoje$/)).not.toBeInTheDocument();
    expect(screen.queryByText("·")).not.toBeInTheDocument();
  });
});

// #186: "N concluídas nesta semana" na visão de hoje.
describe("DayView com as concluídas na semana", () => {
  it("mostra '7 concluídas nesta semana'", () => {
    render(<DayView agenda={agenda({ completedThisWeek: 7 })} />);

    expect(screen.getByText("7 concluídas nesta semana")).toBeInTheDocument();
  });

  it("mostra '1 concluída nesta semana' no singular", () => {
    render(<DayView agenda={agenda({ completedThisWeek: 1 })} />);

    expect(screen.getByText("1 concluída nesta semana")).toBeInTheDocument();
  });

  it("sem concluídas na semana, mostra 'Nenhuma concluída nesta semana'", () => {
    render(<DayView agenda={agenda({ completedThisWeek: 0 })} />);

    expect(
      screen.getByText("Nenhuma concluída nesta semana"),
    ).toBeInTheDocument();
  });

  it("aparece junto do contador de hoje, sem tirá-lo", () => {
    render(
      <DayView agenda={agenda({ completedToday: 2, completedThisWeek: 5 })} />,
    );

    expect(screen.getByText("2 concluídas hoje")).toBeInTheDocument();
    expect(screen.getByText("5 concluídas nesta semana")).toBeInTheDocument();
  });

  it("fora de hoje, não mostra o contador da semana", () => {
    render(
      <DayView
        agenda={agenda({
          day: {
            date: "2026-11-11",
            items: [],
            progress: { completed: 0, total: 0 },
          },
        })}
      />,
    );

    expect(screen.queryByText(/nesta semana/)).not.toBeInTheDocument();
  });
});
