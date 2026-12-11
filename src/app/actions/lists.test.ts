// @vitest-environment node
import { refresh } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { requireSession } from "@/lib/auth/session";
import * as service from "@/lib/lists/service";
import type { TaskList } from "@/lib/lists/types";

import {
  archiveList,
  countListTasks,
  createList,
  deleteList,
  listLists,
  renameList,
  unarchiveList,
} from "./lists";

vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireSession: vi.fn() }));
vi.mock("@/lib/lists/service", async (importOriginal) => {
  const original = await importOriginal<typeof service>();
  return {
    ...original,
    createList: vi.fn(),
    renameList: vi.fn(),
    deleteList: vi.fn(),
    listLists: vi.fn(),
    countListTasks: vi.fn(),
    setListArchived: vi.fn(),
  };
});

const USER_ID = "u1";

const someSession = { user: { id: USER_ID }, session: { id: "s1" } } as Awaited<
  ReturnType<typeof requireSession>
>;

const someList: TaskList = {
  id: "l1",
  name: "Casa",
  archivedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const NOT_FOUND = { ok: false, errors: { id: ["Lista não encontrada."] } };

const calls = [
  ["createList", () => createList({ name: "Casa" })],
  ["renameList", () => renameList({ id: "l1", name: "Casa" })],
  ["deleteList", () => deleteList("l1")],
  ["listLists", () => listLists()],
  ["countListTasks", () => countListTasks("l1")],
] as const;

const mutations = [calls[0], calls[1], calls[2]] as const;

function serviceFn(name: (typeof calls)[number][0]) {
  return vi.mocked(service[name] as (...args: unknown[]) => Promise<unknown>);
}

describe("actions de listas", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(requireSession).mockResolvedValue(someSession);
    for (const [name] of mutations) serviceFn(name).mockResolvedValue(someList);
    vi.mocked(service.listLists).mockResolvedValue([someList]);
    vi.mocked(service.countListTasks).mockResolvedValue(3);
  });

  it.each(calls)(
    "%s sem sessão lança e não chama o serviço",
    async (name, call) => {
      vi.mocked(requireSession).mockRejectedValue(new Error("Não autenticado"));

      await expect(call()).rejects.toThrow("Não autenticado");

      expect(serviceFn(name)).not.toHaveBeenCalled();
      expect(refresh).not.toHaveBeenCalled();
    },
  );

  it.each(mutations)(
    "%s passa o usuário da sessão ao serviço e chama refresh",
    async (name, call) => {
      expect(await call()).toEqual({ ok: true, data: someList });

      expect(serviceFn(name).mock.calls[0][0]).toBe(USER_ID);
      expect(refresh).toHaveBeenCalledOnce();
    },
  );

  it("createList manda o nome sem os espaços das pontas", async () => {
    await createList({ name: "  Casa  " });

    expect(service.createList).toHaveBeenCalledWith(USER_ID, { name: "Casa" });
  });

  it("renameList separa o id do nome", async () => {
    await renameList({ id: "l1", name: "Lar" });

    expect(service.renameList).toHaveBeenCalledWith(USER_ID, "l1", {
      name: "Lar",
    });
  });

  it("listLists e countListTasks leem sem chamar refresh", async () => {
    expect(await listLists()).toEqual({ ok: true, data: [someList] });
    expect(await countListTasks("l1")).toEqual({ ok: true, data: 3 });

    expect(service.countListTasks).toHaveBeenCalledWith(USER_ID, "l1");
    expect(refresh).not.toHaveBeenCalled();
  });

  it.each([
    ["createList", () => createList({ name: "" })],
    ["renameList", () => renameList({ id: "l1", name: "a".repeat(51) })],
  ] as const)(
    "%s devolve o erro do nome sem chamar o serviço",
    async (name, call) => {
      const result = await call();

      expect(result.ok).toBe(false);
      if (!result.ok) expect(Object.keys(result.errors)).toEqual(["name"]);
      expect(serviceFn(name)).not.toHaveBeenCalled();
      expect(refresh).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["createList", () => createList({ name: "Casa" })],
    ["renameList", () => renameList({ id: "l1", name: "Casa" })],
  ] as const)("%s responde nome repetido no campo name", async (name, call) => {
    serviceFn(name).mockRejectedValue(new service.ListNameTakenError());

    expect(await call()).toEqual({
      ok: false,
      errors: { name: ["Já existe uma lista com esse nome."] },
    });
    expect(refresh).not.toHaveBeenCalled();
  });

  it.each([
    ["renameList", () => renameList({ id: "l1", name: "Casa" })],
    ["deleteList", () => deleteList("l1")],
    ["countListTasks", () => countListTasks("l1")],
  ] as const)(
    "%s responde 'Lista não encontrada.' sem chamar refresh",
    async (name, call) => {
      serviceFn(name).mockResolvedValue(null);

      expect(await call()).toEqual(NOT_FOUND);
      expect(refresh).not.toHaveBeenCalled();
    },
  );

  it("um id vazio responde como não encontrada", async () => {
    expect(await deleteList("")).toEqual(NOT_FOUND);
    expect(await countListTasks("")).toEqual(NOT_FOUND);
    expect(service.deleteList).not.toHaveBeenCalled();
    expect(service.countListTasks).not.toHaveBeenCalled();
  });
});

// #182
describe.each([
  ["archiveList", archiveList, true],
  ["unarchiveList", unarchiveList, false],
])("%s", (_name, action, archived) => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(requireSession).mockResolvedValue(someSession);
    vi.mocked(service.setListArchived).mockResolvedValue(someList);
  });

  it("grava para o usuário da sessão e atualiza a tela", async () => {
    await expect(action("l1")).resolves.toEqual({ ok: true, data: someList });

    expect(service.setListArchived).toHaveBeenCalledWith(
      USER_ID,
      "l1",
      archived,
    );
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("sem sessão lança e não chama o serviço", async () => {
    vi.mocked(requireSession).mockRejectedValue(new Error("Não autenticado"));

    await expect(action("l1")).rejects.toThrow("Não autenticado");

    expect(service.setListArchived).not.toHaveBeenCalled();
  });

  it("devolve não encontrada para id vazio ou lista de outro", async () => {
    vi.mocked(service.setListArchived).mockResolvedValue(null);

    await expect(action("")).resolves.toEqual(NOT_FOUND);
    await expect(action("de-outro")).resolves.toEqual(NOT_FOUND);

    expect(service.setListArchived).toHaveBeenCalledTimes(1);
    expect(refresh).not.toHaveBeenCalled();
  });
});
