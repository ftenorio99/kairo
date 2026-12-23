import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { SortableDraggable } from "@dnd-kit/dom/sortable";
import type { DragDropEventHandlers } from "@dnd-kit/react";
import { act, type ComponentProps } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  createTask,
  deleteCompletedTasks,
  reorderTask,
  sortTasksByDueTime,
} from "@/app/actions/tasks";

import {
  clear as clearShortcut,
  getSnapshot as getShortcut,
  request as requestShortcut,
} from "@/lib/shortcuts/requests";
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
  reorderTask: vi.fn(),
  sortTasksByDueTime: vi.fn(),
  deleteCompletedTasks: vi.fn(),
}));

// O provider de verdade, guardando o onDragEnd para os testes simularem o fim do arrasto.
type DragEnd = DragDropEventHandlers["onDragEnd"];
const drag = vi.hoisted(() => ({ end: undefined as DragEnd | undefined }));
vi.mock("@dnd-kit/react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@dnd-kit/react")>();
  return {
    ...actual,
    DragDropProvider: (
      props: ComponentProps<typeof actual.DragDropProvider>,
    ) => {
      drag.end = props.onDragEnd;
      return <actual.DragDropProvider {...props} />;
    },
  };
});

const TODAY = "2026-10-30";
// 00:00: nenhuma tarefa de hoje com hora está vencida, salvo nos testes da #150.
const NOW_TIME = "00:00";

function task(id: string, title: string, completed = false): Task {
  return {
    id,
    title,
    description: null,
    dueDate: null,
    dueTime: null,
    listId: null,
    priority: "medium",
    repeat: null,
    repeatUntil: null,
    completedAt: completed ? new Date("2026-10-30T12:00:00Z") : null,
    reminders: [],
    checklist: [],
    createdAt: new Date("2026-10-30T10:00:00Z"),
    updatedAt: new Date("2026-10-30T10:00:00Z"),
  };
}

describe("TaskList", () => {
  it("mostra as abertas na ordem recebida", () => {
    const open = [task("b", "Segunda"), task("a", "Primeira")];
    render(
      <TaskList open={open} completed={[]} today={TODAY} nowTime={NOW_TIME} />,
    );

    const section = screen.getByRole("region", { name: "Tarefas abertas" });
    const items = within(section).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringContaining("Segunda"),
      expect.stringContaining("Primeira"),
    ]);
  });

  it("mostra o estado vazio e esconde as concluídas quando não há nenhuma", () => {
    render(
      <TaskList open={[]} completed={[]} today={TODAY} nowTime={NOW_TIME} />,
    );

    expect(screen.getByText("Nenhuma tarefa aberta.")).toBeInTheDocument();
    expect(screen.queryByText(/Concluídas/)).not.toBeInTheDocument();
  });

  it("mostra as concluídas num details fechado, com a contagem", () => {
    const completed = [
      task("c", "Feita um", true),
      task("d", "Feita dois", true),
    ];
    render(
      <TaskList
        open={[]}
        completed={completed}
        today={TODAY}
        nowTime={NOW_TIME}
      />,
    );

    const summary = screen.getByText("Concluídas (2)");
    const details = summary.closest("details");
    expect(details).not.toBeNull();
    expect(details).not.toHaveAttribute("open");
    expect(
      within(details!).getAllByRole("listitem", { hidden: true }),
    ).toHaveLength(2);
  });

  it("#171: mostra a data de conclusão só nas concluídas, na ordem recebida", () => {
    const completed = [
      task("c", "Feita hoje", true),
      {
        ...task("d", "Feita antes", true),
        completedAt: new Date("2026-10-28T12:00:00Z"),
      },
    ];
    render(
      <TaskList
        open={[task("a", "Aberta")]}
        completed={completed}
        today={TODAY}
        nowTime={NOW_TIME}
      />,
    );

    const details = screen.getByText("Concluídas (2)").closest("details")!;
    const items = within(details).getAllByRole("listitem", { hidden: true });
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringContaining("concluída hoje"),
      expect.stringContaining("concluída em 28/10"),
    ]);
    const open = screen.getByRole("region", { name: "Tarefas abertas" });
    expect(open).not.toHaveTextContent(/concluída (em|hoje)/);
  });

  it("mostra o formulário de nova tarefa", () => {
    render(
      <TaskList open={[]} completed={[]} today={TODAY} nowTime={NOW_TIME} />,
    );

    expect(
      screen.getByRole("button", { name: "Adicionar" }),
    ).toBeInTheDocument();
  });
});

describe("TaskList e listas", () => {
  const LISTS = [
    {
      id: "l1",
      name: "Casa",
      createdAt: new Date(),
      updatedAt: new Date(),
      archivedAt: null,
    },
  ];

  it("mostra o filtro, a gestão de listas e o nome da lista nas tarefas", () => {
    render(
      <TaskList
        open={[{ ...task("a", "Varrer"), listId: "l1" }]}
        completed={[]}
        today={TODAY}
        nowTime={NOW_TIME}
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

  // #147: as pendentes de cada lista chegam ao filtro.
  it("repassa as pendentes de cada lista ao filtro", () => {
    render(
      <TaskList
        open={[{ ...task("a", "Varrer"), listId: "l1" }]}
        completed={[]}
        today={TODAY}
        nowTime={NOW_TIME}
        lists={LISTS}
        listCounts={{ l1: 1 }}
        activeListId="l1"
      />,
    );

    const nav = screen.getByRole("navigation", { name: "Filtrar por lista" });
    expect(
      within(nav).getByRole("link", { name: "Casa, 1 pendente" }),
    ).toHaveAttribute("aria-current", "page");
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
        archivedAt: null,
      },
    ];
    render(
      <TaskList
        open={[]}
        completed={[]}
        today={TODAY}
        nowTime={NOW_TIME}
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
    // #160, CA6: o painel de criação não tem data de criação.
    expect(within(dialog).queryByText(/criada em/)).not.toBeInTheDocument();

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
    render(
      <TaskList open={[]} completed={[]} today={TODAY} nowTime={NOW_TIME} />,
    );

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

// SPEC-133, CA1 e CA6: o atalho N abre o painel "Nova tarefa" com o título vazio e a lista
// do filtro, e o Esc fecha sem criar.
describe("TaskList e o atalho N", () => {
  const LISTS = [
    {
      id: "l1",
      name: "Casa",
      createdAt: new Date("2026-10-30T10:00:00Z"),
      updatedAt: new Date("2026-10-30T10:00:00Z"),
      archivedAt: null,
    },
  ];

  beforeEach(() => {
    clearShortcut();
    vi.mocked(createTask).mockClear();
  });

  it("chegando pelo atalho, abre o painel ao montar com a lista do filtro", async () => {
    requestShortcut("new-task");
    render(
      <TaskList
        open={[]}
        completed={[]}
        today={TODAY}
        nowTime={NOW_TIME}
        lists={LISTS}
        activeListId="l1"
      />,
    );

    const dialog = await screen.findByRole("dialog", { name: "Nova tarefa" });
    expect(within(dialog).getByLabelText("Título")).toHaveValue("");
    expect(within(dialog).getByLabelText("Lista")).toHaveValue("l1");
    expect(getShortcut()).toBeNull();
  });

  it("já em /tarefas, o atalho abre o painel, e o Esc fecha sem criar", async () => {
    render(
      <TaskList open={[]} completed={[]} today={TODAY} nowTime={NOW_TIME} />,
    );
    const row = screen.getByRole("region", { name: "Nova tarefa" });
    fireEvent.change(within(row).getByLabelText("Título"), {
      target: { value: "rascunho" },
    });

    act(() => requestShortcut("new-task"));
    const dialog = await screen.findByRole("dialog", { name: "Nova tarefa" });
    expect(within(dialog).getByLabelText("Título")).toHaveValue("");

    fireEvent.keyDown(within(dialog).getByLabelText("Título"), {
      key: "Escape",
    });
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Nova tarefa" }),
      ).not.toBeInTheDocument(),
    );
    expect(createTask).not.toHaveBeenCalled();
    // A linha de criação continua como estava.
    expect(within(row).getByLabelText("Título")).toHaveValue("rascunho");
  });
});

// SPEC-125: ordem manual das abertas.
describe("TaskList e reordenação", () => {
  const DAY = "2026-11-10";
  const reorder = vi.mocked(reorderTask);

  function dated(id: string, title: string, dueDate: string | null = DAY) {
    return { ...task(id, title), dueDate };
  }

  const OPEN = [dated("a", "Alfa"), dated("b", "Beta"), dated("c", "Gama")];

  function openTitles() {
    const section = screen.getByRole("region", { name: "Tarefas abertas" });
    return within(section)
      .getAllByRole("listitem")
      .map(
        (item) =>
          within(item).getByText(/^(Alfa|Beta|Gama|Delta)$/).textContent,
      );
  }

  // Fim de arrasto como o dnd-kit entrega: a origem com o índice e o grupo finais.
  function dropAt(
    id: string,
    index: number,
    {
      group = DAY,
      initialGroup = group,
      target = true,
      canceled = false,
    }: {
      group?: string;
      initialGroup?: string;
      target?: boolean;
      canceled?: boolean;
    } = {},
  ) {
    const source = Object.defineProperties(
      Object.create(SortableDraggable.prototype),
      {
        id: { value: id },
        index: { value: index },
        group: { value: group },
        initialGroup: { value: initialGroup },
      },
    );
    const event = {
      operation: { source, target: target ? source : null },
      canceled,
    } as unknown as Parameters<DragEnd>[0];
    act(() => drag.end!(event, {} as Parameters<DragEnd>[1]));
  }

  // Salvamento em andamento, para ver a ordem otimista. O teste termina a promessa no fim:
  // o React junta as ações assíncronas pendentes, e uma que nunca termina seguraria a
  // ordem otimista dos testes seguintes.
  function pendingSave() {
    let resolve!: () => void;
    reorder.mockReturnValue(
      new Promise((done) => {
        resolve = () => done({ ok: true, data: null });
      }),
    );
    return { finish: () => act(async () => resolve()) };
  }

  beforeEach(() => {
    reorder.mockReset();
  });

  it("CA5: a alça aparece só nas abertas cujo grupo visível tem 2 ou mais", () => {
    render(
      <TaskList
        open={[...OPEN, dated("d", "Delta", null)]}
        completed={[{ ...dated("x", "Feita"), completedAt: new Date() }]}
        today={TODAY}
        nowTime={NOW_TIME}
      />,
    );

    for (const title of ["Alfa", "Beta", "Gama"]) {
      expect(
        screen.getByRole("button", { name: `Reordenar ${title}` }),
      ).toBeInTheDocument();
    }
    // Delta está sozinha no grupo sem data; a concluída nunca tem alça.
    expect(
      screen.queryByRole("button", { name: "Reordenar Delta" }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Reordenar Feita", hidden: true }),
    ).toBeNull();
  });

  it("CA5: com uma tarefa só no grupo visível (filtro de lista), não há alça", () => {
    render(
      <TaskList
        open={[dated("a", "Alfa"), dated("b", "Beta", "2026-11-11")]}
        completed={[]}
        today={TODAY}
        nowTime={NOW_TIME}
      />,
    );

    expect(screen.queryByRole("button", { name: /^Reordenar/ })).toBeNull();
  });

  it("#176, CA8: o grupo arrastável é o vencimento com a prioridade", async () => {
    const save = pendingSave();
    const high = (id: string, title: string) => ({
      ...dated(id, title),
      priority: "high" as const,
    });
    render(
      <TaskList
        open={[high("a", "Alfa"), dated("b", "Beta"), dated("c", "Gama")]}
        completed={[]}
        today={TODAY}
        nowTime={NOW_TIME}
      />,
    );

    // Alfa é a única alta do dia: sem alça.
    expect(screen.queryByRole("button", { name: "Reordenar Alfa" })).toBeNull();
    expect(screen.getAllByRole("button", { name: /^Reordenar/ })).toHaveLength(
      2,
    );

    // O índice é o do grupo: o topo de Gama é antes de Beta, e Alfa não sai do lugar.
    dropAt("c", 0);

    expect(reorder).toHaveBeenCalledWith({
      id: "c",
      targetId: "b",
      placement: "before",
    });
    expect(openTitles()).toEqual(["Alfa", "Gama", "Beta"]);
    await save.finish();
  });

  it("ao soltar numa posição nova, mostra a ordem nova e salva relativo à vizinha", async () => {
    const save = pendingSave();
    render(
      <TaskList open={OPEN} completed={[]} today={TODAY} nowTime={NOW_TIME} />,
    );

    dropAt("c", 0);

    expect(reorder).toHaveBeenCalledWith({
      id: "c",
      targetId: "a",
      placement: "before",
    });
    expect(openTitles()).toEqual(["Gama", "Alfa", "Beta"]);
    await save.finish();
  });

  it("descendo, salva como depois da tarefa que ficou logo acima", async () => {
    const save = pendingSave();
    render(
      <TaskList open={OPEN} completed={[]} today={TODAY} nowTime={NOW_TIME} />,
    );

    dropAt("a", 1);

    expect(reorder).toHaveBeenCalledWith({
      id: "a",
      targetId: "b",
      placement: "after",
    });
    expect(openTitles()).toEqual(["Beta", "Alfa", "Gama"]);
    await save.finish();
  });

  it("CA13: soltar na mesma posição não chama a action", () => {
    render(
      <TaskList open={OPEN} completed={[]} today={TODAY} nowTime={NOW_TIME} />,
    );

    dropAt("b", 1);

    expect(reorder).not.toHaveBeenCalled();
    expect(openTitles()).toEqual(["Alfa", "Beta", "Gama"]);
  });

  it("CA6: soltar em outro grupo, fora da lista ou cancelar com Esc não salva nem muda a ordem", () => {
    render(
      <TaskList open={OPEN} completed={[]} today={TODAY} nowTime={NOW_TIME} />,
    );

    dropAt("a", 2, { group: "2026-11-11", initialGroup: DAY });
    dropAt("a", 2, { target: false });
    dropAt("a", 2, { canceled: true });

    expect(reorder).not.toHaveBeenCalled();
    expect(openTitles()).toEqual(["Alfa", "Beta", "Gama"]);
  });

  it.each([
    [
      "devolve erro",
      () =>
        reorder.mockResolvedValue({
          ok: false,
          errors: { id: ["Não foi possível salvar a nova ordem."] },
        }),
    ],
    ["lança exceção", () => reorder.mockRejectedValue(new Error("rede"))],
  ])(
    "CA12: se a action %s, a ordem volta e aparece o alerta",
    async (_name, setup) => {
      setup();
      render(
        <TaskList
          open={OPEN}
          completed={[]}
          today={TODAY}
          nowTime={NOW_TIME}
        />,
      );

      dropAt("c", 0);

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Não foi possível salvar a nova ordem.",
      );
      await waitFor(() =>
        expect(openTitles()).toEqual(["Alfa", "Beta", "Gama"]),
      );
    },
  );
});

// Botão "Ordenar por data/hora" de /tarefas: a ordem é feita no servidor e a lista volta
// de lá ordenada.
describe("TaskList e ordenação por data e hora", () => {
  const sort = vi.mocked(sortTasksByDueTime);

  beforeEach(() => sort.mockReset());

  it("CA4: mostra o botão antes do botão de listas, também com lista vazia e filtro ativo", () => {
    render(
      <TaskList
        open={[]}
        completed={[]}
        today={TODAY}
        nowTime={NOW_TIME}
        lists={[
          {
            id: "l1",
            name: "Trabalho",
            createdAt: new Date("2026-10-30T10:00:00Z"),
            updatedAt: new Date("2026-10-30T10:00:00Z"),
            archivedAt: null,
          },
        ]}
        activeListId="l1"
      />,
    );

    const buttons = screen.getAllByRole("button");
    const sortIndex = buttons.findIndex((b) =>
      b.textContent?.includes("Ordenar por data/hora"),
    );
    const listsIndex = buttons.findIndex((b) =>
      b.textContent?.includes("Gerenciar listas"),
    );
    expect(sortIndex).toBeGreaterThanOrEqual(0);
    expect(listsIndex).toBeGreaterThan(sortIndex);
  });

  it("CA9: se a action devolve erro, mostra a mensagem de erro", async () => {
    sort.mockResolvedValue({
      ok: false,
      errors: { id: ["Não foi possível ordenar as tarefas."] },
    });
    render(
      <TaskList open={[]} completed={[]} today={TODAY} nowTime={NOW_TIME} />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Ordenar por data/hora" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível ordenar as tarefas.",
    );
    expect(sort).toHaveBeenCalledTimes(1);
  });

  it("CA9: se a action lança exceção, mostra a mensagem de erro", async () => {
    sort.mockRejectedValueOnce(new Error("rede"));
    render(
      <TaskList open={[]} completed={[]} today={TODAY} nowTime={NOW_TIME} />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Ordenar por data/hora" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível ordenar as tarefas.",
    );
    expect(sort).toHaveBeenCalledTimes(1);
  });

  it("CA9: o botão fica desabilitado enquanto a action roda", async () => {
    let resolve!: () => void;
    sort.mockReturnValue(
      new Promise((done) => {
        resolve = () => done({ ok: true, data: null });
      }),
    );
    render(
      <TaskList open={[]} completed={[]} today={TODAY} nowTime={NOW_TIME} />,
    );

    const button = screen.getByRole("button", {
      name: "Ordenar por data/hora",
    });
    fireEvent.click(button);

    expect(button).toBeDisabled();
    await act(async () => resolve());
    await waitFor(() => expect(button).toBeEnabled());
  });
});

// #141: "Limpar concluídas" numa lista.
describe("TaskList e limpar concluídas", () => {
  const clear = vi.mocked(deleteCompletedTasks);
  const LISTS = [
    {
      id: "l1",
      name: "Casa",
      createdAt: new Date(),
      updatedAt: new Date(),
      archivedAt: null,
    },
  ];
  const COMPLETED = [
    task("c1", "Feita um", true),
    task("c2", "Feita dois", true),
    task("c3", "Feita três", true),
  ];

  beforeEach(() => clear.mockReset());

  function renderList(props: Partial<ComponentProps<typeof TaskList>> = {}) {
    return render(
      <TaskList
        open={[task("a", "Aberta")]}
        completed={COMPLETED}
        today={TODAY}
        nowTime={NOW_TIME}
        lists={LISTS}
        activeListId="l1"
        {...props}
      />,
    );
  }

  function clearButton() {
    return screen.queryByRole("button", { name: "Limpar concluídas" });
  }

  it("CA1: com uma lista selecionada e concluídas, mostra o botão fora do summary, com a seção recolhida", () => {
    renderList();

    const button = clearButton();
    expect(button).toBeInTheDocument();
    const details = screen.getByText("Concluídas (3)").closest("details");
    expect(details).not.toHaveAttribute("open");
    expect(button!.closest("summary")).toBeNull();
    expect(details!.contains(button)).toBe(false);

    fireEvent.click(button!);
    expect(details).not.toHaveAttribute("open");
  });

  it("CA2: não mostra o botão sem concluídas nem em Todas, Sem lista e caixa de entrada", () => {
    const { unmount } = renderList({ completed: [] });
    expect(clearButton()).not.toBeInTheDocument();
    unmount();

    for (const activeListId of [undefined, null, "entrada"]) {
      const view = renderList({ activeListId });
      expect(screen.getByText("Concluídas (3)")).toBeInTheDocument();
      expect(clearButton()).not.toBeInTheDocument();
      view.unmount();
    }
  });

  it("CA3: clicar pede confirmação com a quantidade, e Cancelar volta sem chamar o servidor", () => {
    renderList();

    fireEvent.click(clearButton()!);

    expect(
      screen.getByText("Excluir 3 tarefas concluídas desta lista?"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Confirmar exclusão" }),
    ).toBeInTheDocument();
    expect(clearButton()).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(clearButton()).toBeInTheDocument();
    expect(
      screen.queryByText("Excluir 3 tarefas concluídas desta lista?"),
    ).not.toBeInTheDocument();
    expect(clear).not.toHaveBeenCalled();
  });

  it("CA3: com uma concluída, o texto fica no singular", () => {
    renderList({ completed: [COMPLETED[0]] });

    fireEvent.click(clearButton()!);

    expect(
      screen.getByText("Excluir 1 tarefa concluída desta lista?"),
    ).toBeInTheDocument();
  });

  it("CA4: confirmar chama a action com a lista, desabilita os botões e, atualizada a tela, a seção some", async () => {
    let resolve!: () => void;
    clear.mockReturnValue(
      new Promise((done) => {
        resolve = () => done({ ok: true, data: 3 });
      }),
    );
    const view = renderList();

    fireEvent.click(clearButton()!);
    fireEvent.click(screen.getByRole("button", { name: "Confirmar exclusão" }));

    expect(clear).toHaveBeenCalledWith("l1");
    expect(
      screen.getByRole("button", { name: "Confirmar exclusão" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeDisabled();

    await act(async () => resolve());
    // O refresh() da action traz a lista sem as concluídas.
    view.rerender(
      <TaskList
        open={[task("a", "Aberta")]}
        completed={[]}
        today={TODAY}
        nowTime={NOW_TIME}
        lists={LISTS}
        activeListId="l1"
      />,
    );

    expect(screen.queryByText(/Concluídas/)).not.toBeInTheDocument();
    expect(clearButton()).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByText("Aberta")).toBeInTheDocument();
  });

  it.each([
    [
      "a action devolve erro",
      () =>
        clear.mockResolvedValue({
          ok: false,
          errors: { listId: ["Lista não encontrada."] },
        }),
    ],
    [
      "a action lança exceção",
      () => clear.mockRejectedValueOnce(new Error("rede")),
    ],
  ])(
    "CA9: se %s, fecha a confirmação, mostra o erro e mantém as tarefas",
    async (_, setUp) => {
      setUp();
      renderList();

      fireEvent.click(clearButton()!);
      fireEvent.click(
        screen.getByRole("button", { name: "Confirmar exclusão" }),
      );

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Não foi possível limpar as concluídas.",
      );
      expect(
        screen.queryByRole("button", { name: "Confirmar exclusão" }),
      ).not.toBeInTheDocument();
      expect(clearButton()).toBeInTheDocument();
      expect(screen.getByText("Concluídas (3)")).toBeInTheDocument();
      for (const item of COMPLETED) {
        expect(screen.getByText(item.title)).toBeInTheDocument();
      }
      expect(clear).toHaveBeenCalledTimes(1);
    },
  );
});

// #166: filtro "Atrasadas".
describe('TaskList com o filtro "Atrasadas"', () => {
  function dated(
    id: string,
    title: string,
    dueDate: string | null,
    dueTime: string | null = null,
  ): Task {
    return { ...task(id, title), dueDate, dueTime };
  }

  function renderOverdue(open: Task[], completed: Task[] = []) {
    return render(
      <TaskList
        open={open}
        completed={completed}
        today={TODAY}
        nowTime="12:00"
        activeListId="atrasadas"
      />,
    );
  }

  function openSection() {
    return screen.getByRole("region", { name: "Tarefas abertas" });
  }

  it("mostra as abertas vencidas, inclusive hoje com hora já passada", () => {
    renderOverdue([
      dated("a", "Do ano passado", "2025-12-31"),
      dated("b", "De ontem", "2026-10-29"),
      dated("c", "De hoje cedo", TODAY, "08:00"),
      dated("d", "De hoje mais tarde", TODAY, "13:00"),
      dated("e", "De hoje sem hora", TODAY),
      dated("f", "De amanhã", "2026-10-31"),
      dated("g", "Sem data", null),
    ]);

    const items = within(openSection()).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringContaining("Do ano passado"),
      expect.stringContaining("De ontem"),
      expect.stringContaining("De hoje cedo"),
    ]);
    expect(within(openSection()).queryByText("De hoje mais tarde")).toBeNull();
    expect(within(openSection()).queryByText("De hoje sem hora")).toBeNull();
  });

  it("avisa quando a tarefa criada não entra no filtro Atrasadas", async () => {
    const create = vi.mocked(createTask);
    create.mockResolvedValueOnce({ ok: true, data: task("n", "Nova") });
    renderOverdue([]);

    const form = screen.getByRole("region", { name: "Nova tarefa" });
    fireEvent.change(within(form).getByLabelText("Título"), {
      target: { value: "Nova" },
    });
    fireEvent.click(within(form).getByRole("button", { name: "Adicionar" }));

    expect(await within(form).findByRole("status")).toHaveTextContent(
      "Tarefa adicionada, mas não aparece no filtro Atrasadas.",
    );
    await waitFor(() =>
      expect(within(form).getByLabelText("Título")).toHaveValue(""),
    );
  });

  it("não mostra o aviso quando a tarefa criada é atrasada", async () => {
    const create = vi.mocked(createTask);
    create.mockResolvedValueOnce({
      ok: true,
      data: { ...task("n", "Nova atrasada"), dueDate: "2026-10-29" },
    });
    renderOverdue([]);

    const form = screen.getByRole("region", { name: "Nova tarefa" });
    fireEvent.change(within(form).getByLabelText("Título"), {
      target: { value: "Nova atrasada" },
    });
    fireEvent.click(within(form).getByRole("button", { name: "Adicionar" }));

    await waitFor(() =>
      expect(within(form).getByLabelText("Título")).toHaveValue(""),
    );
    expect(within(form).getByRole("status")).toBeEmptyDOMElement();
  });

  it("não mostra as concluídas", () => {
    renderOverdue(
      [dated("a", "De ontem", "2026-10-29")],
      [{ ...task("z", "Feita", true), dueDate: "2026-10-29" }],
    );

    expect(screen.queryByText("Feita")).not.toBeInTheDocument();
    expect(screen.queryByText(/Concluídas/)).not.toBeInTheDocument();
  });

  it('sem atrasadas, mostra "Nenhuma tarefa atrasada"', () => {
    renderOverdue([dated("d", "De amanhã", "2026-10-31")]);

    expect(
      within(openSection()).getByText("Nenhuma tarefa atrasada"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Nenhuma tarefa aberta."),
    ).not.toBeInTheDocument();
  });
});
