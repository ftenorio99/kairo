import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  completeTask,
  deleteTask,
  reopenTask,
  updateTask,
} from "@/app/actions/tasks";
import type { TaskList } from "@/lib/lists/types";
import type { ActionResult, Task } from "@/lib/tasks/types";

import { SAVE_ERROR } from "./task-form";
import { TaskItem } from "./task-item";

vi.mock("@/app/actions/tasks", () => ({
  createTask: vi.fn(),
  updateTask: vi.fn(),
  completeTask: vi.fn(),
  reopenTask: vi.fn(),
  deleteTask: vi.fn(),
}));

const complete = vi.mocked(completeTask);
const reopen = vi.mocked(reopenTask);
const remove = vi.mocked(deleteTask);
const update = vi.mocked(updateTask);

const TODAY = "2026-10-30";

const TASK: Task = {
  id: "t1",
  title: "Pagar a conta de luz",
  description: "Pelo aplicativo do banco",
  dueDate: "2026-11-13",
  dueTime: "09:30",
  listId: null,
  repeat: null,
  repeatUntil: null,
  completedAt: null,
  reminders: [],
  createdAt: new Date("2026-10-30T10:00:00Z"),
  updatedAt: new Date("2026-10-30T10:00:00Z"),
};

const COMPLETED: Task = {
  ...TASK,
  completedAt: new Date("2026-10-30T12:00:00Z"),
};

const success: ActionResult<Task> = { ok: true, data: TASK };
const notFound: ActionResult<Task> = {
  ok: false,
  errors: { id: ["Tarefa não encontrada."] },
};

function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

function renderItem(task: Task = TASK) {
  return render(
    <ul>
      <TaskItem task={task} today={TODAY} />
    </ul>,
  );
}

describe("TaskItem", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("SPEC-51 CA7: mostra o resumo da repetição", () => {
    renderItem({ ...TASK, repeat: "weekly", repeatUntil: "2026-12-20" });
    expect(
      screen.getByText("Repete toda semana, até 20/12/2026"),
    ).toBeInTheDocument();
  });

  it("sem regra, não mostra resumo de repetição", () => {
    renderItem();
    expect(screen.queryByText(/^Repete/)).not.toBeInTheDocument();
  });

  it("mostra o título, a descrição e o vencimento formatado", () => {
    renderItem();

    expect(screen.getByText(TASK.title)).toBeInTheDocument();
    expect(screen.getByText("Pelo aplicativo do banco")).toBeInTheDocument();
    expect(screen.getByText("sex., 13 de nov., 09:30")).toBeInTheDocument();
  });

  it("conclui uma tarefa aberta pela caixa de seleção", async () => {
    complete.mockResolvedValue(success);
    renderItem();

    const checkbox = screen.getByRole("checkbox", {
      name: "Concluir Pagar a conta de luz",
    });
    expect(checkbox).not.toBeChecked();
    fireEvent.click(checkbox);

    await waitFor(() => expect(complete).toHaveBeenCalledWith("t1"));
    expect(reopen).not.toHaveBeenCalled();
  });

  it("reabre uma tarefa concluída pela caixa de seleção", async () => {
    reopen.mockResolvedValue(success);
    renderItem(COMPLETED);

    const checkbox = screen.getByRole("checkbox", {
      name: "Reabrir Pagar a conta de luz",
    });
    expect(checkbox).toBeChecked();
    fireEvent.click(checkbox);

    await waitFor(() => expect(reopen).toHaveBeenCalledWith("t1"));
    expect(complete).not.toHaveBeenCalled();
  });

  it("edita no próprio item e volta à leitura depois de salvar", async () => {
    update.mockResolvedValue(success);
    renderItem();

    click("Editar");
    expect(screen.getByLabelText("Título")).toHaveValue(TASK.title);
    click("Salvar");

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({
        id: "t1",
        title: TASK.title,
        description: TASK.description,
        dueDate: TASK.dueDate,
        dueTime: TASK.dueTime,
        reminders: [],
        listId: null,
        repeat: null,
        repeatUntil: null,
      }),
    );
    await waitFor(() =>
      expect(screen.queryByLabelText("Título")).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("button", { name: "Editar" })).toBeInTheDocument();
  });

  it("cancela a edição sem chamar a action", () => {
    renderItem();

    click("Editar");
    fireEvent.change(screen.getByLabelText("Título"), {
      target: { value: "Outro título" },
    });
    click("Cancelar");

    expect(update).not.toHaveBeenCalled();
    expect(screen.getByText(TASK.title)).toBeInTheDocument();
  });

  it("só exclui depois da confirmação", async () => {
    remove.mockResolvedValue(success);
    renderItem();

    click("Excluir");
    expect(remove).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Confirmar exclusão" }),
    ).toBeInTheDocument();

    click("Confirmar exclusão");

    await waitFor(() => expect(remove).toHaveBeenCalledWith("t1"));
  });

  it("cancela a exclusão sem chamar a action", () => {
    renderItem();

    click("Excluir");
    click("Cancelar");

    expect(remove).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Excluir" })).toBeInTheDocument();
  });

  it("mostra a tarefa não encontrada como alerta", async () => {
    complete.mockResolvedValue(notFound);
    renderItem();

    fireEvent.click(screen.getByRole("checkbox"));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Tarefa não encontrada.",
    );
  });

  it("mostra o erro genérico quando a action lança e desabilita os controles durante a action", async () => {
    let fail!: (error: Error) => void;
    remove.mockReturnValue(
      new Promise((_, reject) => {
        fail = reject;
      }),
    );
    renderItem();

    click("Excluir");
    click("Confirmar exclusão");

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Confirmar exclusão" }),
      ).toBeDisabled(),
    );
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeDisabled();
    expect(screen.getByRole("checkbox")).toHaveAttribute(
      "aria-disabled",
      "true",
    );

    fail(new Error("Não autenticado"));

    expect(await screen.findByRole("alert")).toHaveTextContent(SAVE_ERROR);
  });
});

describe("TaskItem e listas", () => {
  const LISTS: TaskList[] = [
    { id: "l1", name: "Casa", createdAt: new Date(), updatedAt: new Date() },
  ];

  it("mostra o nome da lista da tarefa", () => {
    render(
      <ul>
        <TaskItem
          task={{ ...TASK, listId: "l1" }}
          today={TODAY}
          lists={LISTS}
        />
      </ul>,
    );

    expect(screen.getByText("Casa")).toBeInTheDocument();
    expect(screen.getByText("Lista:")).toHaveClass("sr-only");
  });

  it("não mostra lista quando a tarefa não tem, ou a lista não está entre as do usuário", () => {
    render(
      <ul>
        <TaskItem task={TASK} today={TODAY} lists={LISTS} />
        <TaskItem
          task={{ ...TASK, id: "t2", listId: "excluida" }}
          today={TODAY}
          lists={LISTS}
        />
      </ul>,
    );

    expect(screen.queryByText("Lista:")).not.toBeInTheDocument();
  });

  it("passa as listas para o formulário de edição", () => {
    render(
      <ul>
        <TaskItem
          task={{ ...TASK, listId: "l1" }}
          today={TODAY}
          lists={LISTS}
        />
      </ul>,
    );

    click("Editar");

    expect(screen.getByLabelText("Lista")).toHaveValue("l1");
  });
});
