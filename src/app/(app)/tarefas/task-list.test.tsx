import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { Task } from "@/lib/tasks/types";

import { TaskList } from "./task-list";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/app/actions/lists", () => ({
  createList: vi.fn(),
  renameList: vi.fn(),
  deleteList: vi.fn(),
  countListTasks: vi.fn(),
}));
vi.mock("@/app/actions/tasks", () => ({
  createTask: vi.fn(),
  updateTask: vi.fn(),
  completeTask: vi.fn(),
  reopenTask: vi.fn(),
  deleteTask: vi.fn(),
}));

const TODAY = "2026-10-30";

function task(id: string, title: string, completed = false): Task {
  return {
    id,
    title,
    description: null,
    dueDate: null,
    dueTime: null,
    listId: null,
    repeat: null,
    repeatUntil: null,
    completedAt: completed ? new Date("2026-10-30T12:00:00Z") : null,
    reminders: [],
    createdAt: new Date("2026-10-30T10:00:00Z"),
    updatedAt: new Date("2026-10-30T10:00:00Z"),
  };
}

describe("TaskList", () => {
  it("mostra as abertas na ordem recebida", () => {
    const open = [task("b", "Segunda"), task("a", "Primeira")];
    render(<TaskList open={open} completed={[]} today={TODAY} />);

    const section = screen.getByRole("region", { name: "Tarefas abertas" });
    const items = within(section).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringContaining("Segunda"),
      expect.stringContaining("Primeira"),
    ]);
  });

  it("mostra o estado vazio e esconde as concluídas quando não há nenhuma", () => {
    render(<TaskList open={[]} completed={[]} today={TODAY} />);

    expect(screen.getByText("Nenhuma tarefa aberta.")).toBeInTheDocument();
    expect(screen.queryByText(/Concluídas/)).not.toBeInTheDocument();
  });

  it("mostra as concluídas num details fechado, com a contagem", () => {
    const completed = [
      task("c", "Feita um", true),
      task("d", "Feita dois", true),
    ];
    render(<TaskList open={[]} completed={completed} today={TODAY} />);

    const summary = screen.getByText("Concluídas (2)");
    const details = summary.closest("details");
    expect(details).not.toBeNull();
    expect(details).not.toHaveAttribute("open");
    expect(
      within(details!).getAllByRole("listitem", { hidden: true }),
    ).toHaveLength(2);
  });

  it("mostra o formulário de nova tarefa", () => {
    render(<TaskList open={[]} completed={[]} today={TODAY} />);

    expect(
      screen.getByRole("button", { name: "Adicionar" }),
    ).toBeInTheDocument();
  });
});

describe("TaskList e listas", () => {
  const LISTS = [
    { id: "l1", name: "Casa", createdAt: new Date(), updatedAt: new Date() },
  ];

  it("mostra o filtro, a gestão de listas e o nome da lista nas tarefas", () => {
    render(
      <TaskList
        open={[{ ...task("a", "Varrer"), listId: "l1" }]}
        completed={[]}
        today={TODAY}
        lists={LISTS}
        activeListId="l1"
      />,
    );

    const nav = screen.getByRole("navigation", { name: "Filtrar por lista" });
    expect(within(nav).getByRole("link", { name: "Casa" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByText("Gerenciar listas")).toBeInTheDocument();
    const section = screen.getByRole("region", { name: "Tarefas abertas" });
    expect(within(section).getByText("Casa")).toBeInTheDocument();
  });
});
