import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createTask } from "@/app/actions/tasks";
import type { ActionResult, Task } from "@/lib/tasks/types";

import { CAPTURE_ERROR, CAPTURE_SUCCESS, QuickCapture } from "./quick-capture";

vi.mock("@/app/actions/tasks", () => ({ createTask: vi.fn() }));

const create = vi.mocked(createTask);

const TASK: Task = {
  id: "t1",
  title: "Comprar pão",
  description: null,
  dueDate: null,
  dueTime: null,
  listId: null,
  repeat: null,
  repeatUntil: null,
  completedAt: null,
  reminders: [],
  createdAt: new Date("2026-11-09T10:00:00Z"),
  updatedAt: new Date("2026-11-09T10:00:00Z"),
};

const success: ActionResult<Task> = { ok: true, data: TASK };

function field() {
  return screen.getByRole("textbox", { name: "Captura rápida" });
}

function type(value: string) {
  fireEvent.change(field(), { target: { value } });
}

function submit() {
  fireEvent.submit(field().closest("form")!);
}

beforeEach(() => {
  create.mockReset();
});

describe("QuickCapture", () => {
  // SPEC-71, CA2.
  it("cria a tarefa só com o título, limpa o campo, mantém o foco e confirma", async () => {
    create.mockResolvedValue(success);
    render(<QuickCapture />);
    expect(field()).toHaveAttribute("placeholder", "Anotar uma tarefa…");

    field().focus();
    type("Comprar pão");
    submit();

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(CAPTURE_SUCCESS),
    );
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith({ title: "Comprar pão" });
    expect(field()).toHaveValue("");
    expect(field()).toHaveFocus();

    // A confirmação some quando o usuário volta a digitar.
    type("O");
    expect(screen.getByRole("status")).toHaveTextContent("");
  });

  // SPEC-71, CA2 e CA3: o botão também envia, e os espaços nas pontas são cortados.
  it("envia pelo botão e grava o título sem os espaços nas pontas", async () => {
    create.mockResolvedValue(success);
    render(<QuickCapture />);

    type("  Comprar pão  ");
    fireEvent.click(screen.getByRole("button", { name: "Adicionar" }));

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith({ title: "Comprar pão" }),
    );
  });

  // SPEC-71, CA3.
  it.each([
    ["", "Informe o título."],
    ["   ", "Informe o título."],
    ["a".repeat(201), "O título tem no máximo 200 caracteres."],
  ])("não salva %j, mostra o erro e mantém o texto", async (value, message) => {
    render(<QuickCapture />);

    type(value);
    submit();

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(create).not.toHaveBeenCalled();
    expect(field()).toHaveValue(value);
  });

  it("aceita um título com 200 caracteres", async () => {
    create.mockResolvedValue(success);
    render(<QuickCapture />);

    type("a".repeat(200));
    submit();

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith({ title: "a".repeat(200) }),
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });

  // SPEC-71, CA4.
  it("mostra a falha do servidor e mantém o texto", async () => {
    create.mockResolvedValue({ ok: false, errors: {} });
    render(<QuickCapture />);

    type("Comprar pão");
    submit();

    expect(await screen.findByRole("alert")).toHaveTextContent(CAPTURE_ERROR);
    expect(field()).toHaveValue("Comprar pão");
  });

  it("mostra a falha quando a ação lança um erro", async () => {
    create.mockRejectedValue(new Error("rede"));
    render(<QuickCapture />);

    type("Comprar pão");
    submit();

    expect(await screen.findByRole("alert")).toHaveTextContent(CAPTURE_ERROR);
    expect(field()).toHaveValue("Comprar pão");
  });

  it("desabilita o botão durante o envio e chama a ação uma vez com dois Enter", async () => {
    let resolve!: (value: ActionResult<Task>) => void;
    create.mockReturnValue(new Promise((done) => (resolve = done)));
    render(<QuickCapture />);

    type("Comprar pão");
    submit();
    submit();

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Adicionar" })).toBeDisabled(),
    );
    expect(create).toHaveBeenCalledTimes(1);

    resolve(success);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Adicionar" })).toBeEnabled(),
    );
    expect(create).toHaveBeenCalledTimes(1);
  });
});
