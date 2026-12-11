// @vitest-environment node
import { refresh } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { requireSession } from "@/lib/auth/session";
import { ListNotFoundError } from "@/lib/lists/service";
import * as checklist from "@/lib/tasks/checklist";
import * as service from "@/lib/tasks/service";
import type { Task } from "@/lib/tasks/types";

import {
  addChecklistItem,
  completeTask,
  createTask,
  deleteChecklistItem,
  deleteCompletedTasks,
  deleteTask,
  duplicateTask,
  getInboxCount,
  getOpenCountsByList,
  listTasks,
  reopenTask,
  reorderTask,
  setChecklistItemDone,
  updateTask,
} from "./tasks";

vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/lib/tasks/checklist", () => ({
  addChecklistItem: vi.fn(),
  setChecklistItemDone: vi.fn(),
  deleteChecklistItem: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ requireSession: vi.fn() }));
vi.mock("@/lib/tasks/service", () => ({
  createTask: vi.fn(),
  updateTask: vi.fn(),
  completeTask: vi.fn(),
  reopenTask: vi.fn(),
  deleteTask: vi.fn(),
  duplicateTask: vi.fn(),
  listTasks: vi.fn(),
  reorderTask: vi.fn(),
  countInboxTasks: vi.fn(),
  countOpenTasksByList: vi.fn(),
  deleteCompletedInList: vi.fn(),
}));

const USER_ID = "u1";

const someSession = { user: { id: USER_ID }, session: { id: "s1" } } as Awaited<
  ReturnType<typeof requireSession>
>;

const someTask: Task = {
  id: "t1",
  title: "Ler",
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
  createdAt: new Date(),
  updatedAt: new Date(),
};

// Cada action com uma entrada válida, para os casos que valem para todas.
const calls = [
  ["createTask", () => createTask({ title: "Ler" })],
  ["updateTask", () => updateTask({ id: "t1", title: "Ler" })],
  ["completeTask", () => completeTask("t1")],
  ["reopenTask", () => reopenTask("t1")],
  ["deleteTask", () => deleteTask("t1")],
  ["duplicateTask", () => duplicateTask("t1")],
  ["listTasks", () => listTasks()],
] as const;

const mutations = calls.filter(([name]) => name !== "listTasks");

// As funções do serviço têm assinaturas diferentes; nos testes basta tratá-las como uma só.
function serviceFn(name: (typeof calls)[number][0]) {
  return vi.mocked(
    service[name] as (...args: unknown[]) => Promise<Task | Task[] | null>,
  );
}

describe("actions de tarefas", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(requireSession).mockResolvedValue(someSession);
    for (const [name] of mutations) serviceFn(name).mockResolvedValue(someTask);
    vi.mocked(service.listTasks).mockResolvedValue([someTask]);
  });

  describe("sem sessão", () => {
    it.each(calls)("%s lança e não chama o serviço", async (name, call) => {
      vi.mocked(requireSession).mockRejectedValue(new Error("Não autenticado"));

      await expect(call()).rejects.toThrow("Não autenticado");

      expect(serviceFn(name)).not.toHaveBeenCalled();
      expect(refresh).not.toHaveBeenCalled();
    });
  });

  describe("com sessão", () => {
    it.each(mutations)(
      "%s passa o usuário da sessão ao serviço e chama refresh",
      async (name, call) => {
        expect(await call()).toEqual({ ok: true, data: someTask });

        expect(serviceFn(name).mock.calls[0][0]).toBe(USER_ID);
        expect(refresh).toHaveBeenCalledOnce();
      },
    );

    it("createTask manda a entrada já validada", async () => {
      await createTask({ title: "  Ler  ", description: "" });

      expect(service.createTask).toHaveBeenCalledWith(USER_ID, {
        title: "Ler",
        description: null,
      });
    });

    it("updateTask separa o id dos campos", async () => {
      await updateTask({ id: "t1", dueDate: null });

      expect(service.updateTask).toHaveBeenCalledWith(USER_ID, "t1", {
        dueDate: null,
      });
    });

    it("listTasks usa as abertas por padrão e não chama refresh", async () => {
      expect(await listTasks()).toEqual({ ok: true, data: [someTask] });

      expect(service.listTasks).toHaveBeenCalledWith(USER_ID, {
        status: "open",
      });
      expect(refresh).not.toHaveBeenCalled();
    });

    it("listTasks repassa o status pedido", async () => {
      await listTasks({ status: "completed" });

      expect(service.listTasks).toHaveBeenCalledWith(USER_ID, {
        status: "completed",
      });
    });
  });

  describe("erro de validação", () => {
    it("createTask devolve os erros por campo sem chamar o serviço nem refresh", async () => {
      const result = await createTask({ title: "", dueTime: "09:30" });

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(Object.keys(result.errors).sort()).toEqual(["dueTime", "title"]);
      }
      expect(service.createTask).not.toHaveBeenCalled();
      expect(refresh).not.toHaveBeenCalled();
    });

    it("updateTask devolve os erros por campo sem chamar o serviço nem refresh", async () => {
      const result = await updateTask({ id: "t1", title: "a".repeat(201) });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.errors.title).toBeDefined();
      expect(service.updateTask).not.toHaveBeenCalled();
      expect(refresh).not.toHaveBeenCalled();
    });

    it("um id vazio responde como não encontrada", async () => {
      expect(await completeTask("")).toEqual({
        ok: false,
        errors: { id: ["Tarefa não encontrada."] },
      });
      expect(service.completeTask).not.toHaveBeenCalled();
    });

    it("listTasks recusa um status desconhecido", async () => {
      const result = await listTasks({ status: "all" as "open" });

      expect(result.ok).toBe(false);
      expect(service.listTasks).not.toHaveBeenCalled();
    });
  });

  describe("lista", () => {
    it("listTasks repassa o filtro de lista", async () => {
      await listTasks({ status: "open", listId: null });

      expect(service.listTasks).toHaveBeenCalledWith(USER_ID, {
        status: "open",
        listId: null,
      });
    });

    it.each([
      ["createTask", () => createTask({ title: "Ler", listId: "l1" })],
      ["updateTask", () => updateTask({ id: "t1", listId: "l1" })],
    ] as const)(
      "%s responde 'Lista não encontrada.' no campo listId sem chamar refresh",
      async (name, call) => {
        serviceFn(name).mockRejectedValue(new ListNotFoundError());

        expect(await call()).toEqual({
          ok: false,
          errors: { listId: ["Lista não encontrada."] },
        });
        expect(refresh).not.toHaveBeenCalled();
      },
    );

    it("outros erros do serviço continuam lançando", async () => {
      vi.mocked(service.createTask).mockRejectedValue(new Error("banco fora"));

      await expect(createTask({ title: "Ler" })).rejects.toThrow("banco fora");
    });
  });

  describe("tarefa não encontrada", () => {
    it.each(mutations.filter(([name]) => name !== "createTask"))(
      "%s responde 'Tarefa não encontrada.' sem chamar refresh",
      async (name, call) => {
        serviceFn(name).mockResolvedValue(null);

        expect(await call()).toEqual({
          ok: false,
          errors: { id: ["Tarefa não encontrada."] },
        });
        expect(refresh).not.toHaveBeenCalled();
      },
    );
  });

  // SPEC-125, CA15.
  describe("reorderTask", () => {
    const input = { id: "t2", targetId: "t1", placement: "before" } as const;
    const failure = {
      ok: false,
      errors: { id: ["Não foi possível salvar a nova ordem."] },
    };

    it("sem sessão, lança e não chama o serviço", async () => {
      vi.mocked(requireSession).mockRejectedValue(new Error("Não autenticado"));

      await expect(reorderTask(input)).rejects.toThrow("Não autenticado");
      expect(service.reorderTask).not.toHaveBeenCalled();
    });

    it("passa o usuário da sessão e a entrada ao serviço e chama refresh", async () => {
      vi.mocked(service.reorderTask).mockResolvedValue(true);

      expect(await reorderTask(input)).toEqual({ ok: true, data: null });
      expect(service.reorderTask).toHaveBeenCalledWith(USER_ID, input);
      expect(refresh).toHaveBeenCalledOnce();
    });

    it("a recusa do serviço vira o erro da ordem, sem refresh", async () => {
      vi.mocked(service.reorderTask).mockResolvedValue(false);

      expect(await reorderTask(input)).toEqual(failure);
      expect(refresh).not.toHaveBeenCalled();
    });

    it("uma entrada inválida não chama o serviço", async () => {
      expect(
        await reorderTask({ ...input, placement: "inside" as "before" }),
      ).toEqual(failure);
      expect(await reorderTask({ ...input, targetId: "" })).toEqual(failure);
      expect(service.reorderTask).not.toHaveBeenCalled();
    });
  });

  // #140: o número do menu.
  describe("getInboxCount", () => {
    it("sem sessão, lança e não chama o serviço", async () => {
      vi.mocked(requireSession).mockRejectedValue(new Error("Não autenticado"));

      await expect(getInboxCount()).rejects.toThrow("Não autenticado");
      expect(service.countInboxTasks).not.toHaveBeenCalled();
    });

    it("devolve a contagem do usuário da sessão, sem refresh", async () => {
      vi.mocked(service.countInboxTasks).mockResolvedValue(3);

      expect(await getInboxCount()).toBe(3);
      expect(service.countInboxTasks).toHaveBeenCalledWith(USER_ID);
      expect(refresh).not.toHaveBeenCalled();
    });
  });

  // #147: as pendentes de cada lista no filtro de /tarefas.
  describe("getOpenCountsByList", () => {
    it("sem sessão, lança e não chama o serviço", async () => {
      vi.mocked(requireSession).mockRejectedValue(new Error("Não autenticado"));

      await expect(getOpenCountsByList()).rejects.toThrow("Não autenticado");
      expect(service.countOpenTasksByList).not.toHaveBeenCalled();
    });

    it("devolve as contagens do usuário da sessão, sem refresh", async () => {
      vi.mocked(service.countOpenTasksByList).mockResolvedValue({ l1: 2 });

      expect(await getOpenCountsByList()).toEqual({ l1: 2 });
      expect(service.countOpenTasksByList).toHaveBeenCalledWith(USER_ID);
      expect(refresh).not.toHaveBeenCalled();
    });
  });

  // #141: "Limpar concluídas" de uma lista.
  describe("deleteCompletedTasks", () => {
    const listMissing = {
      ok: false,
      errors: { listId: ["Lista não encontrada."] },
    };

    it("sem sessão, lança e não chama o serviço", async () => {
      vi.mocked(requireSession).mockRejectedValue(new Error("Não autenticado"));

      await expect(deleteCompletedTasks("l1")).rejects.toThrow(
        "Não autenticado",
      );
      expect(service.deleteCompletedInList).not.toHaveBeenCalled();
      expect(refresh).not.toHaveBeenCalled();
    });

    it("passa o usuário da sessão e a lista ao serviço, devolve a quantidade e chama refresh", async () => {
      vi.mocked(service.deleteCompletedInList).mockResolvedValue(3);

      expect(await deleteCompletedTasks("l1")).toEqual({ ok: true, data: 3 });
      expect(service.deleteCompletedInList).toHaveBeenCalledWith(USER_ID, "l1");
      expect(refresh).toHaveBeenCalledOnce();
    });

    it("CA8: lista do usuário sem concluídas devolve 0", async () => {
      vi.mocked(service.deleteCompletedInList).mockResolvedValue(0);

      expect(await deleteCompletedTasks("l1")).toEqual({ ok: true, data: 0 });
    });

    it("CA8: um id vazio é recusado sem chamar o serviço nem refresh", async () => {
      expect(await deleteCompletedTasks("")).toEqual(listMissing);
      expect(service.deleteCompletedInList).not.toHaveBeenCalled();
      expect(refresh).not.toHaveBeenCalled();
    });

    it("CA8: lista inexistente ou de outro usuário é recusada sem refresh", async () => {
      vi.mocked(service.deleteCompletedInList).mockRejectedValue(
        new ListNotFoundError(),
      );

      expect(await deleteCompletedTasks("de-outro")).toEqual(listMissing);
      expect(refresh).not.toHaveBeenCalled();
    });

    it("outros erros do serviço continuam lançando, sem refresh", async () => {
      vi.mocked(service.deleteCompletedInList).mockRejectedValue(
        new Error("banco fora"),
      );

      await expect(deleteCompletedTasks("l1")).rejects.toThrow("banco fora");
      expect(refresh).not.toHaveBeenCalled();
    });
  });

  describe("checklist (#180)", () => {
    const items = [{ id: "i1", text: "Encaixotar", done: false }];
    const writes = [
      [
        "addChecklistItem",
        () => addChecklistItem({ taskId: "t1", text: "  Encaixotar  " }),
        [USER_ID, "t1", "Encaixotar"],
        { taskId: ["Tarefa não encontrada."] },
      ],
      [
        "setChecklistItemDone",
        () => setChecklistItemDone({ id: "i1", done: true }),
        [USER_ID, "i1", true],
        { id: ["Item não encontrado."] },
      ],
      [
        "deleteChecklistItem",
        () => deleteChecklistItem("i1"),
        [USER_ID, "i1"],
        { id: ["Item não encontrado."] },
      ],
    ] as const;

    it.each(writes)(
      "%s passa a entrada validada ao serviço e chama refresh",
      async (name, call, args) => {
        vi.mocked(checklist[name]).mockResolvedValue(items);

        expect(await call()).toEqual({ ok: true, data: items });

        expect(checklist[name]).toHaveBeenCalledWith(...args);
        expect(refresh).toHaveBeenCalledOnce();
      },
    );

    it.each(writes)(
      "CA8: %s sem alvo devolve o erro, sem refresh",
      async (name, call, _args, errors) => {
        vi.mocked(checklist[name]).mockResolvedValue(null);

        expect(await call()).toEqual({ ok: false, errors });

        expect(refresh).not.toHaveBeenCalled();
      },
    );

    it.each(writes)(
      "%s sem sessão lança e não chama o serviço",
      async (name, call) => {
        vi.mocked(requireSession).mockRejectedValue(
          new Error("Não autenticado"),
        );

        await expect(call()).rejects.toThrow("Não autenticado");

        expect(checklist[name]).not.toHaveBeenCalled();
      },
    );

    it.each([
      ["   ", "Informe o item."],
      ["a".repeat(201), "O item tem no máximo 200 caracteres."],
    ])(
      "CA2: recusa o texto inválido sem gravar (%#)",
      async (text, message) => {
        expect(await addChecklistItem({ taskId: "t1", text })).toEqual({
          ok: false,
          errors: { text: [message] },
        });
        expect(checklist.addChecklistItem).not.toHaveBeenCalled();
        expect(refresh).not.toHaveBeenCalled();
      },
    );
  });
});
