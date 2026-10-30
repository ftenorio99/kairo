import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createTask, updateTask } from "@/app/actions/tasks";
import type { ActionResult, Task } from "@/lib/tasks/types";

import { SAVE_ERROR, TaskForm } from "./task-form";

vi.mock("@/app/actions/tasks", () => ({
  createTask: vi.fn(),
  updateTask: vi.fn(),
}));

const create = vi.mocked(createTask);
const update = vi.mocked(updateTask);

const TASK: Task = {
  id: "t1",
  title: "Pagar a conta de luz",
  description: "Pelo aplicativo do banco",
  dueDate: "2026-11-13",
  dueTime: "09:30",
  completedAt: null,
  createdAt: new Date("2026-10-30T10:00:00Z"),
  updatedAt: new Date("2026-10-30T10:00:00Z"),
};

const success: ActionResult<Task> = { ok: true, data: TASK };

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

describe("TaskForm na criação", () => {
  beforeEach(() => {
    create.mockReset();
    update.mockReset();
  });

  it("cria só com o título e esconde os campos opcionais", async () => {
    create.mockResolvedValue(success);
    render(<TaskForm mode="create" />);

    expect(screen.queryByLabelText("Descrição")).not.toBeInTheDocument();
    type("Título", "Comprar pão");
    click("Adicionar");

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith({ title: "Comprar pão" }),
    );
  });

  it("envia os detalhes com a descrição cortada e limpa o formulário", async () => {
    create.mockResolvedValue(success);
    render(<TaskForm mode="create" />);

    click("Mais detalhes");
    type("Título", "Pagar a conta de luz");
    type("Descrição", "  Pelo aplicativo  ");
    type("Data", "2026-11-13");
    type("Hora", "09:30");
    click("Adicionar");

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith({
        title: "Pagar a conta de luz",
        description: "Pelo aplicativo",
        dueDate: "2026-11-13",
        dueTime: "09:30",
      }),
    );
    await waitFor(() =>
      expect(screen.getByLabelText("Título")).toHaveValue(""),
    );
    expect(screen.getByLabelText("Descrição")).toHaveValue("");
    expect(screen.getByLabelText("Data")).toHaveValue("");
    expect(screen.getByLabelText("Título")).toHaveFocus();
  });

  it("envia a descrição só com espaços como null", async () => {
    create.mockResolvedValue(success);
    render(<TaskForm mode="create" />);

    click("Mais detalhes");
    type("Título", "Comprar pão");
    type("Descrição", "   ");
    click("Adicionar");

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith({
        title: "Comprar pão",
        description: null,
        dueDate: null,
        dueTime: null,
      }),
    );
  });

  it("mostra os erros embaixo de cada campo e mantém o que foi digitado", async () => {
    create.mockResolvedValue({
      ok: false,
      errors: {
        title: ["Informe o título."],
        dueTime: ["Informe a data para usar uma hora."],
      },
    });
    render(<TaskForm mode="create" />);

    click("Mais detalhes");
    type("Título", "   ");
    type("Descrição", "Algo");
    click("Adicionar");

    const title = screen.getByLabelText("Título");
    await waitFor(() => expect(title).toHaveAttribute("aria-invalid", "true"));
    expect(title).toHaveAccessibleDescription("Informe o título.");
    expect(screen.getByLabelText("Hora")).toHaveAccessibleDescription(
      "Informe a data para usar uma hora.",
    );
    expect(screen.getByLabelText("Descrição")).not.toHaveAttribute(
      "aria-invalid",
    );
    expect(title).toHaveValue("   ");
    expect(screen.getByLabelText("Descrição")).toHaveValue("Algo");
  });

  it("desabilita a hora sem data e apaga a hora ao apagar a data", () => {
    render(<TaskForm mode="create" />);

    click("Mais detalhes");
    expect(screen.getByLabelText("Hora")).toBeDisabled();

    type("Data", "2026-11-13");
    expect(screen.getByLabelText("Hora")).toBeEnabled();
    type("Hora", "09:30");

    type("Data", "");
    expect(screen.getByLabelText("Hora")).toBeDisabled();
    expect(screen.getByLabelText("Hora")).toHaveValue("");
  });

  it("mostra o erro genérico quando a action lança e desabilita os botões durante o envio", async () => {
    let fail!: (error: Error) => void;
    create.mockReturnValue(
      new Promise((_, reject) => {
        fail = reject;
      }),
    );
    render(<TaskForm mode="create" />);

    type("Título", "Comprar pão");
    click("Adicionar");

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Adicionar" })).toBeDisabled(),
    );
    expect(
      screen.getByRole("button", { name: "Mais detalhes" }),
    ).toBeDisabled();
    expect(screen.getByLabelText("Título")).toHaveAttribute("readonly");

    fail(new Error("Não autenticado"));

    expect(await screen.findByRole("alert")).toHaveTextContent(SAVE_ERROR);
    expect(screen.getByLabelText("Título")).toHaveValue("Comprar pão");
    expect(screen.getByRole("button", { name: "Adicionar" })).toBeEnabled();
  });
});

describe("TaskForm na edição", () => {
  beforeEach(() => {
    create.mockReset();
    update.mockReset();
  });

  it("vem preenchido e envia data e hora juntas", async () => {
    const onDone = vi.fn();
    update.mockResolvedValue(success);
    render(<TaskForm mode="edit" task={TASK} onDone={onDone} />);

    expect(screen.getByLabelText("Título")).toHaveValue(TASK.title);
    expect(screen.getByLabelText("Hora")).toHaveValue("09:30");
    type("Título", "Pagar a conta de água");
    click("Salvar");

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({
        id: "t1",
        title: "Pagar a conta de água",
        description: "Pelo aplicativo do banco",
        dueDate: "2026-11-13",
        dueTime: "09:30",
      }),
    );
    expect(onDone).toHaveBeenCalled();
  });

  it("apagar a data envia data e hora nulas", async () => {
    update.mockResolvedValue(success);
    render(<TaskForm mode="edit" task={TASK} />);

    type("Data", "");
    click("Salvar");

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({ dueDate: null, dueTime: null }),
      ),
    );
  });

  it("mostra o erro de id como alerta geral", async () => {
    update.mockResolvedValue({
      ok: false,
      errors: { id: ["Tarefa não encontrada."] },
    });
    const onDone = vi.fn();
    render(<TaskForm mode="edit" task={TASK} onDone={onDone} />);

    click("Salvar");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Tarefa não encontrada.",
    );
    expect(onDone).not.toHaveBeenCalled();
  });
});
