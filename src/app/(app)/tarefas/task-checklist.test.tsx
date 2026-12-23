import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  addChecklistItem,
  deleteChecklistItem,
  setChecklistItemDone,
  updateTask,
} from "@/app/actions/tasks";
import type { ChecklistItem, Task } from "@/lib/tasks/types";

import { TaskChecklist } from "./task-checklist";
import { SAVE_ERROR, TaskForm } from "./task-form";
import { TaskItem } from "./task-item";

vi.mock("@/app/actions/tasks", () => ({
  createTask: vi.fn(),
  updateTask: vi.fn(),
  completeTask: vi.fn(),
  reopenTask: vi.fn(),
  deleteTask: vi.fn(),
  addChecklistItem: vi.fn(),
  setChecklistItemDone: vi.fn(),
  deleteChecklistItem: vi.fn(),
}));

const add = vi.mocked(addChecklistItem);
const setDone = vi.mocked(setChecklistItemDone);
const remove = vi.mocked(deleteChecklistItem);

const ITEMS: ChecklistItem[] = [
  { id: "i1", text: "Encaixotar", done: false },
  { id: "i2", text: "Chamar o frete", done: true },
];

const TASK: Task = {
  id: "t1",
  title: "Mudança",
  description: null,
  dueDate: null,
  dueTime: null,
  listId: null,
  priority: "medium",
  repeat: null,
  repeatUntil: null,
  completedAt: null,
  reminders: [],
  checklist: [],
  createdAt: new Date("2026-10-30T10:00:00Z"),
  updatedAt: new Date("2026-10-30T10:00:00Z"),
};

const success = { ok: true, data: ITEMS } as const;

function field() {
  return screen.getByLabelText("Novo item");
}

function type(value: string) {
  fireEvent.change(field(), { target: { value } });
}

function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

describe("TaskChecklist", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("CA1: adiciona o item, limpa o campo e mantém o foco nele", async () => {
    add.mockResolvedValue(success);
    render(<TaskChecklist taskId="t1" items={[]} />);

    expect(
      screen.getByRole("heading", { name: "Checklist" }),
    ).toBeInTheDocument();
    type("Encaixotar");
    click("Adicionar");

    await waitFor(() => expect(field()).toHaveValue(""));
    expect(add).toHaveBeenCalledWith({ taskId: "t1", text: "Encaixotar" });
    expect(field()).toHaveFocus();
  });

  it("CA2: mostra o erro no campo e mantém o texto", async () => {
    add.mockResolvedValue({
      ok: false,
      errors: { text: ["Informe o item."] },
    });
    render(<TaskChecklist taskId="t1" items={[]} />);

    type("   ");
    click("Adicionar");

    await waitFor(() =>
      expect(field()).toHaveAccessibleDescription("Informe o item."),
    );
    expect(field()).toHaveAttribute("aria-invalid", "true");
    expect(field()).toHaveValue("   ");
  });

  it("tira o erro do item ao digitar de novo", async () => {
    add.mockResolvedValue({
      ok: false,
      errors: { text: ["Informe o item."] },
    });
    render(<TaskChecklist taskId="t1" items={[]} />);

    type("   ");
    click("Adicionar");
    await waitFor(() =>
      expect(field()).toHaveAttribute("aria-invalid", "true"),
    );

    type("Encaixotar");
    expect(field()).not.toHaveAttribute("aria-invalid");
    expect(field()).not.toHaveAccessibleDescription("Informe o item.");
  });

  it("CA3: enviar o campo não envia a tarefa nem apaga o que não foi salvo", async () => {
    add.mockResolvedValue(success);
    const item = (task: Task) => (
      <ul>
        <TaskItem task={task} today="2026-10-30" nowTime="00:00" />
      </ul>
    );
    const { rerender } = render(item(TASK));
    click("Editar");
    const dialog = await screen.findByRole("dialog", { name: "Editar tarefa" });
    const title = within(dialog).getByLabelText("Título");
    fireEvent.change(title, { target: { value: "Título não salvo" } });

    // O Enter num campo envia o formulário dele, que não pode ser o da tarefa.
    const form = (field() as HTMLInputElement).form!;
    expect(form).not.toContainElement(title);
    expect(
      within(form).getByRole("button", { name: "Adicionar" }),
    ).toHaveAttribute("type", "submit");
    type("Encaixotar");
    fireEvent.submit(form);

    await waitFor(() => expect(field()).toHaveValue(""));
    // O refresh() da action devolve a tarefa com o item novo.
    rerender(item({ ...TASK, checklist: ITEMS }));
    expect(updateTask).not.toHaveBeenCalled();
    expect(dialog).toBeInTheDocument();
    expect(title).toHaveValue("Título não salvo");
  });

  it("CA1: o formulário de criação não tem a seção", () => {
    render(<TaskForm mode="create" detailed />);

    expect(screen.queryByText("Checklist")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Novo item")).not.toBeInTheDocument();
  });

  it("CA4: marca, desmarca e exclui na hora, riscando o marcado", async () => {
    setDone.mockResolvedValue(success);
    remove.mockResolvedValue(success);
    render(<TaskChecklist taskId="t1" items={ITEMS} />);

    expect(screen.getByText("Chamar o frete")).toHaveClass("line-through");
    expect(screen.getByText("Encaixotar")).not.toHaveClass("line-through");

    const open = screen.getByRole("checkbox", { name: "Marcar Encaixotar" });
    expect(open).not.toBeChecked();
    fireEvent.click(open);
    await waitFor(() =>
      expect(setDone).toHaveBeenCalledWith({ id: "i1", done: true }),
    );

    const done = screen.getByRole("checkbox", {
      name: "Desmarcar Chamar o frete",
    });
    expect(done).toBeChecked();
    await waitFor(() => expect(done).not.toHaveAttribute("data-disabled"));
    fireEvent.click(done);
    await waitFor(() =>
      expect(setDone).toHaveBeenCalledWith({ id: "i2", done: false }),
    );

    const button = screen.getByRole("button", {
      name: "Excluir item Encaixotar",
    });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    await waitFor(() => expect(remove).toHaveBeenCalledWith("i1"));
  });

  it("CA12: um erro inesperado aparece na seção", async () => {
    setDone.mockRejectedValue(new Error("banco fora"));
    render(<TaskChecklist taskId="t1" items={ITEMS} />);

    fireEvent.click(
      screen.getByRole("checkbox", { name: "Marcar Encaixotar" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(SAVE_ERROR);
  });

  it("mostra a mensagem de um item que não existe mais", async () => {
    remove.mockResolvedValue({
      ok: false,
      errors: { id: ["Item não encontrado."] },
    });
    render(<TaskChecklist taskId="t1" items={ITEMS} />);

    click("Excluir item Encaixotar");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Item não encontrado.",
    );
  });
});
