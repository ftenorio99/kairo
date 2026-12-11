import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  completeTask,
  deleteTask,
  duplicateTask,
  reopenTask,
  updateTask,
} from "@/app/actions/tasks";
import type { TaskList } from "@/lib/lists/types";
import type { ActionResult, Task } from "@/lib/tasks/types";

import { SAVE_ERROR } from "./task-form";
import { DragHandle, TaskItem } from "./task-item";

vi.mock("@/app/actions/tasks", () => ({
  createTask: vi.fn(),
  updateTask: vi.fn(),
  completeTask: vi.fn(),
  reopenTask: vi.fn(),
  deleteTask: vi.fn(),
  duplicateTask: vi.fn(),
}));

const complete = vi.mocked(completeTask);
const reopen = vi.mocked(reopenTask);
const remove = vi.mocked(deleteTask);
const update = vi.mocked(updateTask);
const duplicate = vi.mocked(duplicateTask);

const TODAY = "2026-10-30";
// 00:00: nenhuma tarefa de hoje com hora está vencida, salvo nos testes da #150.
const NOW_TIME = "00:00";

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
      <TaskItem task={task} today={TODAY} nowTime={NOW_TIME} />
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

  it.each([
    [[true, true, false, false, false], "2/5", "2 de 5 itens concluídos"],
    [[false], "0/1", "0 de 1 item concluído"],
  ])("#180 CA6: mostra o progresso do checklist (%j)", (done, short, long) => {
    renderItem({
      ...TASK,
      checklist: done.map((value, index) => ({
        id: `i${index}`,
        text: `Item ${index}`,
        done: value,
      })),
    });

    expect(screen.getByText(short)).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText(long)).toHaveClass("sr-only");
  });

  it("#180 CA6: sem itens, não mostra o progresso", () => {
    const { container } = renderItem();

    expect(
      container.querySelector('[data-slot="checklist-progress"]'),
    ).toBeNull();
  });

  it("#180 CA1: o painel de edição tem a seção Checklist", async () => {
    renderItem();

    click("Editar");
    const dialog = await screen.findByRole("dialog", { name: "Editar tarefa" });

    expect(
      within(dialog).getByRole("heading", { name: "Checklist" }),
    ).toBeInTheDocument();
  });

  it("mostra o título, a descrição e o vencimento formatado", () => {
    renderItem();

    expect(screen.getByText(TASK.title)).toBeInTheDocument();
    expect(screen.getByText("Pelo aplicativo do banco")).toBeInTheDocument();
    expect(screen.getByText("sex., 13 de nov., 09:30")).toBeInTheDocument();

    for (const label of ["Editar", "Excluir"]) {
      const button = screen.getByRole("button", { name: label });
      expect(button).toHaveAttribute("aria-label", label);
      expect(button).toHaveAttribute("title", label);
      expect(button).toHaveTextContent("");
      expect(button.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    }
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

  it("SPEC-92 CA1 e CA3: edita no painel e o fecha depois de salvar", async () => {
    update.mockResolvedValue(success);
    renderItem();

    click("Editar");
    const dialog = await screen.findByRole("dialog", { name: "Editar tarefa" });
    expect(within(dialog).getByLabelText("Título")).toHaveValue(TASK.title);
    // O item continua na lista, em leitura, e não vira formulário. Com o painel modal
    // aberto, o resto da página fica fora da árvore de acessibilidade.
    const item = screen.getByRole("listitem", { hidden: true });
    expect(within(item).queryByLabelText("Título")).not.toBeInTheDocument();
    expect(within(item).getByText(TASK.title)).toBeInTheDocument();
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
        priority: "medium",
      }),
    );
    await waitFor(() =>
      expect(screen.queryByLabelText("Título")).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("button", { name: "Editar" })).toBeInTheDocument();
  });

  it("SPEC-92 CA5: cancela a edição sem chamar a action e fecha o painel", async () => {
    renderItem();

    click("Editar");
    await screen.findByRole("dialog", { name: "Editar tarefa" });
    fireEvent.change(screen.getByLabelText("Título"), {
      target: { value: "Outro título" },
    });
    click("Cancelar");

    expect(update).not.toHaveBeenCalled();
    expect(screen.getByText(TASK.title)).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Editar tarefa" }),
      ).not.toBeInTheDocument(),
    );
    // O foco volta ao "Editar" do item.
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Editar" })).toHaveFocus(),
    );
  });

  it("SPEC-92 CA4: um erro ao salvar mantém o painel aberto, com o alerta", async () => {
    update.mockResolvedValue(notFound);
    renderItem();

    click("Editar");
    const dialog = await screen.findByRole("dialog", { name: "Editar tarefa" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Salvar" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Tarefa não encontrada.",
    );
    expect(
      screen.getByRole("dialog", { name: "Editar tarefa" }),
    ).toBeInTheDocument();
  });

  it("SPEC-92 CA7: marca o vencimento atrasado com o chip em âmbar", () => {
    renderItem({ ...TASK, dueDate: "2026-10-29", dueTime: null });
    expect(screen.getByText("Atrasada")).toBeInTheDocument();
  });

  it("SPEC-92 CA11: a concluída fica tachada, regular e com opacidade de 45%", () => {
    renderItem(COMPLETED);
    expect(screen.getByText(TASK.title)).toHaveClass(
      "line-through",
      "opacity-45",
      "font-normal",
    );
  });

  it("SPEC-92 CA12: as ações somem até o hover ou o foco só com mouse", () => {
    renderItem();
    const actions = document.querySelector('[data-slot="task-actions"]');
    expect(actions).toHaveClass(
      "[@media(hover:hover)]:opacity-0",
      "[@media(hover:hover)]:group-hover:opacity-100",
      "[@media(hover:hover)]:group-focus-within:opacity-100",
    );
    // Sem a condição de hover, nenhuma classe esconde as ações (toque).
    expect(actions?.className).not.toMatch(/(^|\s)opacity-0/);
    expect(screen.getByRole("listitem")).toHaveClass("group");
  });

  it("SPEC-92 CA12: a confirmação de exclusão fica sempre visível", () => {
    renderItem();
    click("Excluir");
    const actions = document.querySelector('[data-slot="task-actions"]');
    expect(actions?.className).not.toMatch(/opacity-0/);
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

describe("TaskItem e duplicar (#197)", () => {
  const COPY: Task = { ...TASK, id: "t2", title: `${TASK.title} (cópia)` };

  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("o painel de edição tem o botão Duplicar", async () => {
    renderItem();

    click("Editar");
    const dialog = await screen.findByRole("dialog", { name: "Editar tarefa" });

    expect(
      within(dialog).getByRole("button", { name: "Duplicar" }),
    ).toBeInTheDocument();
  });

  it("duplica a tarefa do painel, fecha o painel dela e não mostra a mensagem na original", async () => {
    duplicate.mockResolvedValue({ ok: true, data: COPY });
    renderItem();

    click("Editar");
    const dialog = await screen.findByRole("dialog", { name: "Editar tarefa" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Duplicar" }));

    await waitFor(() => expect(duplicate).toHaveBeenCalledWith("t1"));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Editar tarefa" }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.queryByText("Tarefa duplicada.")).not.toBeInTheDocument();
  });

  it("a cópia abre o próprio painel com a mensagem Tarefa duplicada.", async () => {
    duplicate.mockResolvedValue({ ok: true, data: COPY });
    const { rerender } = renderItem();

    click("Editar");
    const dialog = await screen.findByRole("dialog", { name: "Editar tarefa" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Duplicar" }));
    await waitFor(() => expect(duplicate).toHaveBeenCalled());

    // Depois do refresh(), a cópia chega à lista como outro item.
    rerender(
      <ul>
        <TaskItem task={COPY} today={TODAY} nowTime={NOW_TIME} />
      </ul>,
    );

    const copyDialog = await screen.findByRole("dialog", {
      name: "Editar tarefa",
    });
    expect(within(copyDialog).getByLabelText("Título")).toHaveValue(COPY.title);
    expect(within(copyDialog).getByText("Tarefa duplicada.")).toHaveAttribute(
      "role",
      "status",
    );
  });

  it("a mensagem some quando o painel da cópia fecha", async () => {
    duplicate.mockResolvedValue({ ok: true, data: COPY });
    const { rerender } = renderItem();

    click("Editar");
    const dialog = await screen.findByRole("dialog", { name: "Editar tarefa" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Duplicar" }));
    await waitFor(() => expect(duplicate).toHaveBeenCalled());
    rerender(
      <ul>
        <TaskItem task={COPY} today={TODAY} nowTime={NOW_TIME} />
      </ul>,
    );
    await screen.findByText("Tarefa duplicada.");

    click("Cancelar");
    await waitFor(() =>
      expect(screen.queryByText("Tarefa duplicada.")).not.toBeInTheDocument(),
    );
    click("Editar");

    await screen.findByRole("dialog", { name: "Editar tarefa" });
    expect(screen.queryByText("Tarefa duplicada.")).not.toBeInTheDocument();
  });

  it("um erro ao duplicar mantém o painel aberto, com o alerta", async () => {
    duplicate.mockResolvedValue(notFound);
    renderItem();

    click("Editar");
    const dialog = await screen.findByRole("dialog", { name: "Editar tarefa" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Duplicar" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Tarefa não encontrada.",
    );
    expect(
      screen.getByRole("dialog", { name: "Editar tarefa" }),
    ).toBeInTheDocument();
  });

  it("mostra o erro genérico quando a action lança", async () => {
    duplicate.mockRejectedValue(new Error("falhou"));
    renderItem();

    click("Editar");
    const dialog = await screen.findByRole("dialog", { name: "Editar tarefa" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Duplicar" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      SAVE_ERROR,
    );
  });
});

describe("TaskItem e listas", () => {
  const LISTS: TaskList[] = [
    {
      id: "l1",
      name: "Casa",
      createdAt: new Date(),
      updatedAt: new Date(),
      archivedAt: null,
    },
  ];

  it("mostra o nome da lista da tarefa", () => {
    render(
      <ul>
        <TaskItem
          task={{ ...TASK, listId: "l1" }}
          today={TODAY}
          nowTime={NOW_TIME}
          lists={LISTS}
        />
      </ul>,
    );

    expect(screen.getByText("Casa")).toBeInTheDocument();
    expect(screen.getByText("Lista:")).toHaveClass("sr-only");
    // SPEC-92 CA10: o nome da lista é um chip neutro.
    expect(document.querySelector('[data-slot="list-chip"]')).toHaveClass(
      "bg-muted",
      "border-border",
    );
  });

  it("CA6: continua mostrando o nome da lista arquivada", () => {
    render(
      <ul>
        <TaskItem
          task={{ ...TASK, listId: "l1" }}
          today={TODAY}
          nowTime={NOW_TIME}
          lists={[{ ...LISTS[0], archivedAt: new Date() }]}
        />
      </ul>,
    );

    expect(screen.getByText("Casa")).toBeInTheDocument();
  });

  it("não mostra lista quando a tarefa não tem, ou a lista não está entre as do usuário", () => {
    render(
      <ul>
        <TaskItem task={TASK} today={TODAY} nowTime={NOW_TIME} lists={LISTS} />
        <TaskItem
          task={{ ...TASK, id: "t2", listId: "excluida" }}
          today={TODAY}
          nowTime={NOW_TIME}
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
          nowTime={NOW_TIME}
          lists={LISTS}
        />
      </ul>,
    );

    click("Editar");

    expect(screen.getByLabelText("Lista")).toHaveValue("l1");
  });
});

// SPEC-125, CA5: a alça vem só quando a lista a passa, às tarefas que podem ser
// reordenadas.
// #176, CA5: o indicador de prioridade alta.
describe("TaskItem e a prioridade", () => {
  const chip = () => document.querySelector('[data-slot="priority-chip"]');

  it("a aberta de prioridade alta mostra Alta, com o nome acessível", () => {
    renderItem({ ...TASK, dueDate: null, dueTime: null, priority: "high" });

    expect(chip()).toHaveTextContent("Prioridade: Alta");
    expect(screen.getByText("Prioridade:")).toHaveClass("sr-only");
  });

  it.each([
    ["aberta média", TASK],
    ["aberta baixa", { ...TASK, priority: "low" as const }],
    ["concluída alta", { ...COMPLETED, priority: "high" as const }],
  ])("a tarefa %s não mostra indicador", (_, task) => {
    renderItem(task);

    expect(chip()).toBeNull();
  });
});

describe("TaskItem e a alça de reordenar", () => {
  it("sem as ligações do arrasto, não mostra a alça", () => {
    renderItem();

    expect(screen.queryByRole("button", { name: /^Reordenar/ })).toBeNull();
  });

  it("com as ligações, mostra a alça antes da caixa de seleção e liga os elementos", () => {
    const ref = vi.fn();
    const handleRef = vi.fn();
    render(
      <ul>
        <TaskItem
          task={TASK}
          today={TODAY}
          nowTime={NOW_TIME}
          ref={ref}
          handle={<DragHandle title={TASK.title} handleRef={handleRef} />}
        />
      </ul>,
    );

    const handle = screen.getByRole("button", {
      name: "Reordenar Pagar a conta de luz",
    });
    const checkbox = screen.getByRole("checkbox", {
      name: "Concluir Pagar a conta de luz",
    });
    expect(
      handle.compareDocumentPosition(checkbox) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(handleRef).toHaveBeenCalledWith(handle);
    expect(ref).toHaveBeenCalledWith(screen.getByRole("listitem"));
  });
});

// #150: a tarefa de hoje com a hora já passada fica atrasada.
describe("TaskItem e o vencimento pela hora (#150)", () => {
  function renderAt(task: Task, nowTime: string) {
    return render(
      <ul>
        <TaskItem task={task} today={TODAY} nowTime={nowTime} />
      </ul>,
    );
  }

  function chip() {
    return document.querySelector<HTMLElement>('[data-slot="due-chip"]');
  }

  it("CA6: a de hoje com a hora passada mostra Atrasada, a data e a hora, no lugar de Hoje", () => {
    renderAt({ ...TASK, dueDate: TODAY, dueTime: "09:30" }, "09:31");

    expect(chip()).toHaveAttribute("data-status", "overdue");
    expect(chip()).toHaveTextContent("Atrasada");
    expect(chip()).toHaveTextContent("sex., 30 de out., 09:30");
    expect(chip()).not.toHaveTextContent("Hoje");
  });

  it("CA6: a de hoje com a hora por vir continua com Hoje e a hora", () => {
    renderAt({ ...TASK, dueDate: TODAY, dueTime: "09:30" }, "09:30");

    expect(chip()).toHaveAttribute("data-status", "today");
    expect(chip()).toHaveTextContent("Hoje");
    expect(chip()).toHaveTextContent("09:30");
    expect(screen.queryByText("Atrasada")).not.toBeInTheDocument();
  });

  it("CA4: a concluída de hoje com a hora passada não fica atrasada", () => {
    renderAt({ ...COMPLETED, dueDate: TODAY, dueTime: "09:30" }, "18:00");

    expect(chip()).not.toHaveAttribute("data-status", "overdue");
    expect(screen.queryByText("Atrasada")).not.toBeInTheDocument();
  });

  it("CA10: Atrasada é texto do item, lido pelo leitor de tela", () => {
    renderAt({ ...TASK, dueDate: TODAY, dueTime: "09:30" }, "10:00");

    const item = screen.getByRole("listitem");
    expect(within(item).getByText("Atrasada")).toBeVisible();
    expect(within(item).getByText("Atrasada")).not.toHaveAttribute(
      "aria-hidden",
    );
    expect(item).toHaveTextContent(/Atrasada/);
  });
});

// #160: a data de criação aparece só no painel "Editar tarefa".
describe("TaskItem e a data de criação (#160)", () => {
  // O `createdAt` do fixture, 10:00 em UTC, é 07:00 em São Paulo.
  const CREATED = "criada em 30/10 às 07:00";

  beforeEach(() => {
    vi.resetAllMocks();
  });

  async function openPanel(task: Task) {
    renderItem(task);
    click("Editar");
    return screen.findByRole("dialog", { name: "Editar tarefa" });
  }

  it("CA4: o painel da tarefa aberta mostra a criação num <time>, fora do formulário", async () => {
    update.mockResolvedValue(success);
    const dialog = await openPanel(TASK);

    const time = within(dialog).getByText(CREATED);
    expect(time.tagName).toBe("TIME");
    expect(time).toHaveAttribute("dateTime", TASK.createdAt.toISOString());
    expect(time.closest("form")).toBeNull();

    fireEvent.click(within(dialog).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(update).toHaveBeenCalled());
    expect(update.mock.calls[0][0]).not.toHaveProperty("createdAt");
  });

  it("CA5: o painel da tarefa concluída mostra o mesmo texto", async () => {
    const dialog = await openPanel(COMPLETED);

    expect(within(dialog).getByText(CREATED)).toBeInTheDocument();
  });

  it("CA6: com o painel fechado, o item não mostra a criação", () => {
    renderItem();

    expect(screen.queryByText(/criada em/)).not.toBeInTheDocument();
  });

  it("CA7: a ocorrência recorrente mostra o createdAt dela mesma", async () => {
    const dialog = await openPanel({
      ...TASK,
      id: "t2",
      repeat: "weekly",
      createdAt: new Date("2026-10-23T18:45:00Z"),
    });

    expect(
      within(dialog).getByText("criada em 23/10 às 15:45"),
    ).toBeInTheDocument();
  });
});
