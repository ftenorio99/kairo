import { render, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { listLists } from "@/app/actions/lists";
import { getReminderSettings } from "@/app/actions/reminders";
import { listTasks } from "@/app/actions/tasks";
import type { Task } from "@/lib/tasks/types";

import TasksPage from "./page";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  unstable_rethrow: vi.fn(),
}));
vi.mock("@/app/actions/lists", () => ({
  listLists: vi.fn(),
  createList: vi.fn(),
  renameList: vi.fn(),
  deleteList: vi.fn(),
  countListTasks: vi.fn(),
}));
vi.mock("@/app/actions/reminders", () => ({ getReminderSettings: vi.fn() }));
vi.mock("@/app/actions/tasks", () => ({
  listTasks: vi.fn(),
  getOpenCountsByList: vi.fn(async () => ({})),
  createTask: vi.fn(),
  updateTask: vi.fn(),
  completeTask: vi.fn(),
  reopenTask: vi.fn(),
  deleteTask: vi.fn(),
  reorderTask: vi.fn(),
  sortTasksByDueTime: vi.fn(),
  deleteCompletedTasks: vi.fn(),
}));

function task(
  title: string,
  dueDate: string | null,
  extra: Partial<Task> = {},
): Task {
  return {
    id: title,
    title,
    description: null,
    dueDate,
    dueTime: null,
    listId: null,
    repeat: null,
    repeatUntil: null,
    completedAt: null,
    reminders: [],
    createdAt: new Date("2026-10-01T10:00:00Z"),
    updatedAt: new Date("2026-10-01T10:00:00Z"),
    ...extra,
  };
}

const OPEN = [
  task("Semana passada", "2026-10-23", { listId: "l1" }),
  task("Ontem", "2026-10-29"),
  task("Hoje cedo", "2026-10-30", { dueTime: "08:00" }),
  task("Hoje sem hora", "2026-10-30"),
  task("Amanhã", "2026-10-31"),
  task("Sem data", null),
];
const COMPLETED = [
  task("Feita atrasada", "2026-10-20", {
    completedAt: new Date("2026-10-30T12:00:00Z"),
  }),
];

function mockTasks(open: Task[]) {
  vi.mocked(listTasks).mockImplementation(async (input) => ({
    ok: true,
    data: input?.status === "completed" ? COMPLETED : open,
  }));
}

// O jsdom não renderiza Server Components assíncronos: o teste chama o componente que a
// página põe dentro do Suspense e renderiza o que ele devolve.
async function renderPage(lista?: string) {
  const main = TasksPage({
    searchParams: Promise.resolve(lista ? { lista } : {}),
  }) as ReactElement<{ children: ReactElement[] }>;
  const suspense = main.props.children[1] as ReactElement<{
    children: ReactElement;
  }>;
  const tasks = suspense.props.children as ReactElement<object>;
  const component = tasks.type as (props: object) => Promise<ReactElement>;
  return render(await component(tasks.props));
}

function openSection() {
  return screen.getByRole("region", { name: "Tarefas abertas" });
}

function shownTitles() {
  return OPEN.map((item) => item.title).filter((title) =>
    within(openSection()).queryByText(title),
  );
}

describe("página de tarefas com o filtro Atrasadas (#167)", () => {
  beforeEach(() => {
    // 23:30 de 30/10 em São Paulo, já 31/10 em UTC.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-31T02:30:00Z"));
    vi.mocked(listLists).mockResolvedValue({
      ok: true,
      data: [
        {
          id: "l1",
          name: "Casa",
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
    });
    vi.mocked(getReminderSettings).mockResolvedValue({
      ok: false,
      errors: {},
    });
    vi.mocked(listTasks).mockReset();
    mockTasks(OPEN);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("CA2: mostra as abertas de datas anteriores a hoje em São Paulo, com ou sem lista", async () => {
    await renderPage("atrasadas");

    expect(shownTitles()).toEqual(["Semana passada", "Ontem"]);
    expect(listTasks).toHaveBeenCalledWith({
      status: "open",
      listId: undefined,
      inbox: false,
    });
  });

  it("CA3: não mostra as sem data, de hoje (mesmo com a hora passada) nem futuras", async () => {
    await renderPage("atrasadas");

    for (const title of ["Hoje cedo", "Hoje sem hora", "Amanhã", "Sem data"]) {
      expect(screen.queryByText(title)).not.toBeInTheDocument();
    }
  });

  it("CA4: não busca nem mostra concluídas", async () => {
    await renderPage("atrasadas");

    expect(screen.queryByText("Feita atrasada")).not.toBeInTheDocument();
    expect(screen.queryByText(/Concluídas/)).not.toBeInTheDocument();
    expect(listTasks).not.toHaveBeenCalledWith(
      expect.objectContaining({ status: "completed" }),
    );
  });

  it("CA5: só com tarefas em dia, mostra a mensagem do filtro", async () => {
    mockTasks(OPEN.slice(2));

    await renderPage("atrasadas");

    expect(screen.getByText("Nenhuma tarefa atrasada")).toBeInTheDocument();
  });

  it('CA6: não mostra "Lista não encontrada" e marca só "Atrasadas"', async () => {
    await renderPage("atrasadas");

    expect(screen.queryByText(/Lista não encontrada/)).not.toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Filtrar por lista" });
    const current = within(nav)
      .getAllByRole("link")
      .filter((link) => link.getAttribute("aria-current") === "page");
    expect(current.map((link) => link.textContent)).toEqual(["Atrasadas"]);
  });

  it("sem o filtro, continua mostrando todas as abertas e as concluídas", async () => {
    await renderPage();

    expect(shownTitles()).toEqual(OPEN.map((item) => item.title));
    expect(screen.getByText("Concluídas (1)")).toBeInTheDocument();
  });
});
