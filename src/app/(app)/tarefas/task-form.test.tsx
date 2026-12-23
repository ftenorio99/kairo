import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createTask, updateTask } from "@/app/actions/tasks";
import type { TaskList } from "@/lib/lists/types";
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
        reminders: [],
        repeat: null,
        repeatUntil: null,
        priority: "medium",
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
        reminders: [],
        repeat: null,
        repeatUntil: null,
        priority: "medium",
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

  it("tira o erro do campo ao corrigi-lo e mantém o erro dos outros campos", async () => {
    create.mockResolvedValue({
      ok: false,
      errors: {
        title: ["Informe o título."],
        dueTime: ["Informe a data para usar uma hora."],
      },
    });
    render(<TaskForm mode="create" />);

    click("Mais detalhes");
    click("Adicionar");
    const title = screen.getByLabelText("Título");
    const dueTime = screen.getByLabelText("Hora");
    await waitFor(() => expect(title).toHaveAttribute("aria-invalid", "true"));
    expect(dueTime).toHaveAttribute("aria-invalid", "true");

    type("Título", "Comprar pão");
    expect(title).not.toHaveAttribute("aria-invalid");
    expect(title).not.toHaveAccessibleDescription("Informe o título.");
    expect(dueTime).toHaveAttribute("aria-invalid", "true");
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
    // O alerta aparece um instante antes de a transição acabar e reabilitar o botão.
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Adicionar" })).toBeEnabled(),
    );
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
        reminders: [],
        listId: null,
        repeat: null,
        repeatUntil: null,
        priority: "medium",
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

describe("TaskForm e listas", () => {
  const LISTS: TaskList[] = [
    {
      id: "l1",
      name: "Casa",
      createdAt: new Date(),
      updatedAt: new Date(),
      archivedAt: null,
    },
    {
      id: "l2",
      name: "Compras",
      createdAt: new Date(),
      updatedAt: new Date(),
      archivedAt: null,
    },
  ];

  beforeEach(() => {
    create.mockReset();
    update.mockReset();
    create.mockResolvedValue(success);
    update.mockResolvedValue(success);
  });

  it("com uma lista no filtro, cria só com o título já naquela lista", async () => {
    render(<TaskForm mode="create" lists={LISTS} defaultListId="l2" />);

    type("Título", "Leite");
    click("Adicionar");

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith({ title: "Leite", listId: "l2" }),
    );
  });

  it("o campo Lista vem com a lista do filtro e pode ser trocado", async () => {
    render(<TaskForm mode="create" lists={LISTS} defaultListId="l2" />);

    click("Mais detalhes");
    expect(screen.getByLabelText("Lista")).toHaveValue("l2");
    expect(
      within(screen.getByLabelText("Lista"))
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Sem lista", "Casa", "Compras"]);

    type("Título", "Varrer");
    fireEvent.change(screen.getByLabelText("Lista"), {
      target: { value: "l1" },
    });
    click("Adicionar");

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Varrer", listId: "l1" }),
      ),
    );
    await waitFor(() =>
      expect(screen.getByLabelText("Lista")).toHaveValue("l2"),
    );
  });

  it("sem filtro de lista, cria sem listId", async () => {
    render(<TaskForm mode="create" lists={LISTS} />);

    click("Mais detalhes");
    expect(screen.getByLabelText("Lista")).toHaveValue("");
    type("Título", "Ler");
    click("Adicionar");

    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(create.mock.calls[0][0]).not.toHaveProperty("listId");
  });

  it("na edição, envia a lista escolhida ou null para Sem lista", async () => {
    render(
      <TaskForm mode="edit" task={{ ...TASK, listId: "l1" }} lists={LISTS} />,
    );

    expect(screen.getByLabelText("Lista")).toHaveValue("l1");
    fireEvent.change(screen.getByLabelText("Lista"), { target: { value: "" } });
    click("Salvar");

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({ id: "t1", listId: null }),
      ),
    );
  });

  it("CA7: o seletor não oferece arquivadas na criação", () => {
    const old = {
      ...LISTS[1],
      id: "l9",
      name: "Velha",
      archivedAt: new Date(),
    };
    render(<TaskForm mode="create" lists={[...LISTS, old]} detailed />);

    const options = Array.from(
      screen.getByLabelText("Lista").querySelectorAll("option"),
    ).map((option) => option.textContent);
    expect(options).toEqual(["Sem lista", "Casa", "Compras"]);
  });

  it("CA7: na edição, a lista arquivada da tarefa vem selecionada com o sufixo, sem outras arquivadas, e salvar mantém o vínculo", async () => {
    const old = {
      ...LISTS[1],
      id: "l9",
      name: "Velha",
      archivedAt: new Date(),
    };
    const other = {
      ...LISTS[1],
      id: "l8",
      name: "Outra",
      archivedAt: new Date(),
    };
    render(
      <TaskForm
        mode="edit"
        task={{ ...TASK, listId: "l9" }}
        lists={[...LISTS, old, other]}
      />,
    );

    expect(screen.getByLabelText("Lista")).toHaveValue("l9");
    const options = Array.from(
      screen.getByLabelText("Lista").querySelectorAll("option"),
    ).map((option) => option.textContent);
    expect(options).toEqual([
      "Sem lista",
      "Casa",
      "Compras",
      "Velha (arquivada)",
    ]);
    click("Salvar");

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({ id: "t1", listId: "l9" }),
      ),
    );
  });

  it("mostra 'Lista não encontrada.' embaixo do campo Lista", async () => {
    update.mockResolvedValue({
      ok: false,
      errors: { listId: ["Lista não encontrada."] },
    });
    render(
      <TaskForm mode="edit" task={{ ...TASK, listId: "l1" }} lists={LISTS} />,
    );

    click("Salvar");

    const field = screen.getByLabelText("Lista");
    await waitFor(() => expect(field).toHaveAttribute("aria-invalid", "true"));
    expect(screen.getByText("Lista não encontrada.")).toHaveAttribute(
      "id",
      field.getAttribute("aria-describedby"),
    );
  });

  it("com os detalhes fechados, abre os detalhes para mostrar o erro da lista", async () => {
    create.mockResolvedValue({
      ok: false,
      errors: { listId: ["Lista não encontrada."] },
    });
    render(<TaskForm mode="create" lists={LISTS} defaultListId="l1" />);

    type("Título", "Varrer");
    click("Adicionar");

    const field = await screen.findByLabelText("Lista");
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Lista não encontrada.")).toHaveAttribute(
      "id",
      field.getAttribute("aria-describedby"),
    );
    expect(screen.getByLabelText("Título")).toHaveValue("Varrer");
  });
});

// SPEC-26, CA12, e SPEC-27, CA4: a lista de lembretes da tarefa.
describe("TaskForm com lembretes", () => {
  beforeEach(() => {
    create.mockReset();
    update.mockReset();
  });

  it("a lista só aparece com data e esvazia quando a hora entra ou sai", () => {
    render(<TaskForm mode="create" allDayTime="20:00" />);
    click("Mais detalhes");

    expect(
      screen.queryByRole("group", { name: "Lembretes" }),
    ).not.toBeInTheDocument();
    type("Data", "2026-11-13");
    click("Adicionar lembrete");
    expect(screen.getByLabelText("Lembrete 1")).toHaveValue("day-before");

    // Ganhar a hora troca as opções e esvazia a lista.
    type("Hora", "09:30");
    expect(screen.queryByLabelText("Lembrete 1")).not.toBeInTheDocument();
    click("Adicionar lembrete");
    type("Lembrete 1", "30");

    // Mudar a hora sem perdê-la mantém a escolha.
    type("Hora", "10:00");
    expect(screen.getByLabelText("Lembrete 1")).toHaveValue("30");

    // Apagar a data some com a lista.
    type("Data", "");
    expect(
      screen.queryByRole("group", { name: "Lembretes" }),
    ).not.toBeInTheDocument();
  });

  it("manda os lembretes com a data e a hora", async () => {
    create.mockResolvedValue(success);
    render(<TaskForm mode="create" />);
    click("Mais detalhes");

    type("Título", "Pagar a conta de luz");
    type("Data", "2026-11-13");
    type("Hora", "09:30");
    click("Adicionar lembrete");
    type("Lembrete 1", "1440");
    click("Adicionar lembrete");
    click("Adicionar");

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          dueDate: "2026-11-13",
          dueTime: "09:30",
          reminders: [1440, 0],
        }),
      ),
    );
  });

  it("tarefa só com data sem horário nos Ajustes não deixa adicionar", () => {
    render(<TaskForm mode="create" />);
    click("Mais detalhes");
    type("Data", "2026-11-13");
    expect(
      screen.queryByRole("button", { name: "Adicionar lembrete" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ajustes" })).toBeInTheDocument();
  });

  it("na edição, vem com os lembretes da tarefa", () => {
    render(<TaskForm mode="edit" task={{ ...TASK, reminders: [1440, 60] }} />);
    expect(screen.getByLabelText("Lembrete 1")).toHaveValue("1440");
    expect(screen.getByLabelText("Lembrete 2")).toHaveValue("60");
  });
});

// #176, CA4: o campo "Prioridade".
describe("TaskForm com prioridade", () => {
  beforeEach(() => {
    create.mockReset();
    update.mockReset();
  });

  function choose(value: string) {
    fireEvent.change(screen.getByLabelText("Prioridade"), {
      target: { value },
    });
  }

  it("na criação, começa em Média, envia a escolhida e volta para Média", async () => {
    create.mockResolvedValue(success);
    render(<TaskForm mode="create" />);
    click("Mais detalhes");

    const field = screen.getByLabelText<HTMLSelectElement>("Prioridade");
    expect(field).toHaveValue("medium");
    expect([...field.options].map((option) => option.text)).toEqual([
      "Alta",
      "Média",
      "Baixa",
    ]);

    type("Título", "Comprar pão");
    choose("high");
    click("Adicionar");

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({ priority: "high" }),
      ),
    );
    await waitFor(() => expect(field).toHaveValue("medium"));
  });

  it("na edição, mostra a prioridade gravada e salva a nova", async () => {
    update.mockResolvedValue(success);
    render(<TaskForm mode="edit" task={{ ...TASK, priority: "low" }} />);
    expect(screen.getByLabelText("Prioridade")).toHaveValue("low");

    choose("high");
    click("Salvar");

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({ priority: "high" }),
      ),
    );
  });
});

// SPEC-51, CA7: campos de repetição.
describe("TaskForm com repetição", () => {
  beforeEach(() => {
    create.mockReset();
    update.mockReset();
  });

  function select(label: string, value: string) {
    fireEvent.change(screen.getByLabelText(label, { exact: true }), {
      target: { value },
    });
  }

  it("Repetir só aparece com data e o Até só com uma repetição", () => {
    render(<TaskForm mode="create" />);
    click("Mais detalhes");

    expect(screen.queryByLabelText("Repetir")).not.toBeInTheDocument();
    type("Data", "2026-11-09");
    expect(screen.getByLabelText("Repetir")).toHaveValue("");
    expect(
      screen.queryByLabelText("Até", { exact: true }),
    ).not.toBeInTheDocument();

    select("Repetir", "weekly");
    expect(screen.getByLabelText("Até", { exact: true })).toHaveValue("");
  });

  it("voltar para Não repete e apagar a data limpam os campos", () => {
    render(<TaskForm mode="create" />);
    click("Mais detalhes");
    type("Data", "2026-11-09");
    select("Repetir", "weekly");
    select("Até", "2026-12-20");

    select("Repetir", "");
    expect(
      screen.queryByLabelText("Até", { exact: true }),
    ).not.toBeInTheDocument();
    select("Repetir", "weekly");
    expect(screen.getByLabelText("Até", { exact: true })).toHaveValue("");

    type("Data", "");
    expect(screen.queryByLabelText("Repetir")).not.toBeInTheDocument();
    type("Data", "2026-11-09");
    expect(screen.getByLabelText("Repetir")).toHaveValue("");
  });

  it("manda a repetição e o Até com a data", async () => {
    create.mockResolvedValue(success);
    render(<TaskForm mode="create" />);
    click("Mais detalhes");
    type("Título", "Regar as plantas");
    type("Data", "2026-11-09");
    select("Repetir", "weekly");
    select("Até", "2026-12-20");
    click("Adicionar");

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          dueDate: "2026-11-09",
          repeat: "weekly",
          repeatUntil: "2026-12-20",
        }),
      ),
    );
  });

  it("na edição, vem com a regra salva", () => {
    render(
      <TaskForm
        mode="edit"
        task={{ ...TASK, repeat: "monthly", repeatUntil: "2027-01-13" }}
      />,
    );
    expect(screen.getByLabelText("Repetir")).toHaveValue("monthly");
    expect(screen.getByLabelText("Até", { exact: true })).toHaveValue(
      "2027-01-13",
    );
  });

  it("mostra o erro da repetição embaixo do campo", async () => {
    create.mockResolvedValue({
      ok: false,
      errors: { repeatUntil: ["A repetição termina antes do início."] },
    });
    render(<TaskForm mode="create" />);
    click("Mais detalhes");
    type("Título", "Regar");
    type("Data", "2026-11-09");
    select("Repetir", "daily");
    select("Até", "2026-11-01");
    click("Adicionar");

    expect(
      await screen.findByText("A repetição termina antes do início."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Até", { exact: true })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });
});

describe("TaskForm e o contador da descrição", () => {
  const WARNING = "A descrição está perto do limite de 5000 caracteres.";

  beforeEach(() => {
    create.mockReset();
    update.mockReset();
  });

  function fill(length: number) {
    type("Descrição", "a".repeat(length));
  }

  it("CA1: mostra o contador na criação com os detalhes abertos", () => {
    render(<TaskForm mode="create" />);
    expect(screen.queryByText("0 / 5000")).not.toBeInTheDocument();

    click("Mais detalhes");

    expect(screen.getByText("0 / 5000")).toBeInTheDocument();
  });

  it("CA1: na edição, conta a descrição já salva", () => {
    render(<TaskForm mode="edit" task={TASK} />);

    expect(
      screen.getByText(`${TASK.description!.length} / 5000`),
    ).toBeInTheDocument();
  });

  it("CA2: atualiza a cada mudança e zera depois de criar a tarefa", async () => {
    create.mockResolvedValue(success);
    render(<TaskForm mode="create" />);
    click("Mais detalhes");
    type("Título", "Comprar pão");

    type("Descrição", "abc");
    expect(screen.getByText("3 / 5000")).toBeInTheDocument();
    type("Descrição", "ab");
    expect(screen.getByText("2 / 5000")).toBeInTheDocument();
    fill(120);
    expect(screen.getByText("120 / 5000")).toBeInTheDocument();
    click("Adicionar");

    expect(await screen.findByText("0 / 5000")).toBeInTheDocument();
  });

  it("CA3: usa a cor de aviso a partir de 90% do limite", () => {
    render(<TaskForm mode="create" />);
    click("Mais detalhes");

    fill(4499);
    expect(screen.getByText("4499 / 5000")).toHaveClass(
      "text-muted-foreground",
    );
    expect(screen.getByText("4499 / 5000")).not.toHaveClass("text-warning");
    expect(screen.queryByText(WARNING)).not.toBeInTheDocument();

    fill(4500);
    expect(screen.getByText("4500 / 5000")).toHaveClass("text-warning");

    fill(5001);
    expect(screen.getByText("5001 / 5000")).toHaveClass("text-warning");

    fill(4499);
    expect(screen.getByText("4499 / 5000")).not.toHaveClass("text-warning");
    expect(screen.queryByText(WARNING)).not.toBeInTheDocument();
  });

  it("CA4: avisa o leitor de tela com um texto fixo a partir de 90%", () => {
    render(<TaskForm mode="create" />);
    click("Mais detalhes");
    const status = screen.getByRole("status");
    expect(status).toHaveClass("sr-only");

    fill(4499);
    expect(status).toBeEmptyDOMElement();
    fill(4500);
    expect(status).toHaveTextContent(WARNING);
    fill(4501);
    expect(status).toHaveTextContent(WARNING);
    fill(4499);
    expect(status).toBeEmptyDOMElement();
  });

  it("CA5: aceita passar do limite e associa o contador e o erro ao campo", async () => {
    const error = "A descrição tem no máximo 5000 caracteres.";
    update.mockResolvedValue({ ok: false, errors: { description: [error] } });
    render(<TaskForm mode="edit" task={TASK} />);
    const field = screen.getByLabelText("Descrição");
    expect(field).not.toHaveAttribute("maxlength");

    fill(5001);
    expect(screen.getByText("5001 / 5000")).toBeInTheDocument();
    expect(field).toHaveAccessibleDescription("5001 / 5000");
    click("Salvar");

    expect(await screen.findByText(error)).toBeInTheDocument();
    expect(field).toHaveAccessibleDescription(`${error} 5001 / 5000`);
    expect(field).toHaveAttribute("aria-invalid", "true");
  });
});
