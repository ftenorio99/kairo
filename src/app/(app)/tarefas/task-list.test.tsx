import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { createTask } from "@/app/actions/tasks";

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
    expect(
      screen.getByRole("button", { name: "Gerenciar listas" }),
    ).toBeInTheDocument();
    expect(nav.parentElement?.parentElement).toHaveClass("space-y-4");
    const section = screen.getByRole("region", { name: "Tarefas abertas" });
    expect(within(section).getByText("Casa")).toBeInTheDocument();
  });

  // SPEC-92, CA6.
  it('cria na linha sem painel, e "Mais detalhes" abre o painel com o título e a lista', async () => {
    const create = vi.mocked(createTask);
    create.mockResolvedValue({ ok: true, data: task("n", "Comprar pão") });
    const lists = [
      {
        id: "l1",
        name: "Casa",
        createdAt: new Date("2026-10-30T10:00:00Z"),
        updatedAt: new Date("2026-10-30T10:00:00Z"),
      },
    ];
    render(
      <TaskList
        open={[]}
        completed={[]}
        today={TODAY}
        lists={lists}
        activeListId="l1"
      />,
    );

    const row = screen.getByRole("region", { name: "Nova tarefa" });
    fireEvent.change(within(row).getByLabelText("Título"), {
      target: { value: "Comprar pão" },
    });
    fireEvent.click(within(row).getByRole("button", { name: "Mais detalhes" }));

    const dialog = await screen.findByRole("dialog", { name: "Nova tarefa" });
    expect(within(dialog).getByLabelText("Título")).toHaveValue("Comprar pão");
    expect(within(dialog).getByLabelText("Lista")).toHaveValue("l1");
    expect(within(dialog).getByLabelText("Data")).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Adicionar" }));

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Comprar pão", listId: "l1" }),
      ),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Nova tarefa" }),
      ).not.toBeInTheDocument(),
    );
    // O título levado ao painel sai da linha depois de criar.
    expect(
      within(
        screen.getByRole("region", { name: "Nova tarefa" }),
      ).getByLabelText("Título"),
    ).toHaveValue("");
  });

  it('"Adicionar" na linha cria sem abrir o painel', async () => {
    const create = vi.mocked(createTask);
    create.mockResolvedValue({ ok: true, data: task("n", "Ligar") });
    render(<TaskList open={[]} completed={[]} today={TODAY} />);

    const row = screen.getByRole("region", { name: "Nova tarefa" });
    fireEvent.change(within(row).getByLabelText("Título"), {
      target: { value: "Ligar" },
    });
    fireEvent.click(within(row).getByRole("button", { name: "Adicionar" }));

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith({ title: "Ligar" }),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
