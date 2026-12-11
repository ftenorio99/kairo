import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { getDb } from "@/db";
import { task, taskList, user } from "@/db/schema";
import { completeTask, createTask, deleteTask } from "@/lib/tasks/service";
import { resetAuthTables } from "@/test/db";

import {
  ListNameTakenError,
  countListTasks,
  createList,
  deleteList,
  getList,
  listLists,
  listListsForApi,
  renameList,
  setListArchived,
} from "./service";

const OWNER = "user-owner";
const OTHER = "user-other";

async function rawList(id: string) {
  const [row] = await getDb()
    .select()
    .from(taskList)
    .where(eq(taskList.id, id));
  return row;
}

async function rawTask(id: string) {
  const [row] = await getDb().select().from(task).where(eq(task.id, id));
  return row;
}

// Recua o updated_at gravado em um segundo e devolve o novo valor (veja tasks/service.db.test.ts).
async function backdateList(id: string) {
  const [row] = await getDb()
    .update(taskList)
    .set({ updatedAt: sql`${taskList.updatedAt} - interval '1 second'` })
    .where(eq(taskList.id, id))
    .returning();
  return row.updatedAt;
}

async function backdateTask(id: string) {
  const [row] = await getDb()
    .update(task)
    .set({ updatedAt: sql`${task.updatedAt} - interval '1 second'` })
    .where(eq(task.id, id))
    .returning();
  return row.updatedAt;
}

function names(lists: { name: string }[]) {
  return lists.map((item) => item.name);
}

describe("serviço de listas", () => {
  beforeEach(async () => {
    await resetAuthTables();
    await getDb()
      .insert(user)
      .values([
        { id: OWNER, name: "Dono", email: "dono@exemplo.com" },
        { id: OTHER, name: "Outro", email: "outro@exemplo.com" },
      ]);
  });

  describe("createList e listLists", () => {
    it("grava a lista do usuário e lista em ordem alfabética, sem diferença de maiúsculas", async () => {
      const created = await createList(OWNER, { name: "trabalho" });
      await createList(OWNER, { name: "Casa" });
      await createList(OWNER, { name: "compras" });
      await createList(OTHER, { name: "Academia" });

      expect(created).toMatchObject({ name: "trabalho" });
      expect((await rawList(created.id)).userId).toBe(OWNER);
      expect(names(await listLists(OWNER))).toEqual([
        "Casa",
        "compras",
        "trabalho",
      ]);
    });

    it("recusa nome repetido com outra caixa, mas aceita o mesmo nome em outro usuário", async () => {
      await createList(OWNER, { name: "Casa" });

      await expect(createList(OWNER, { name: "CASA" })).rejects.toBeInstanceOf(
        ListNameTakenError,
      );
      await expect(createList(OTHER, { name: "Casa" })).resolves.toMatchObject({
        name: "Casa",
      });
      expect(names(await listLists(OWNER))).toEqual(["Casa"]);
    });

    it("aceita o nome de uma lista excluída", async () => {
      const old = await createList(OWNER, { name: "Casa" });
      await deleteList(OWNER, old.id);

      await expect(createList(OWNER, { name: "casa" })).resolves.toMatchObject({
        name: "casa",
      });
    });
  });

  describe("renameList", () => {
    it("muda o nome e renova updatedAt, mantendo as tarefas na lista", async () => {
      const list = await createList(OWNER, { name: "Casa" });
      const item = await createTask(OWNER, { title: "Lavar", listId: list.id });
      const before = await backdateList(list.id);

      const renamed = await renameList(OWNER, list.id, { name: "Lar" });

      expect(renamed).toMatchObject({ id: list.id, name: "Lar" });
      expect(renamed!.updatedAt.getTime()).toBeGreaterThan(before.getTime());
      expect((await rawTask(item.id)).listId).toBe(list.id);
    });

    it("recusa o nome de outra lista do usuário, mas aceita trocar só a caixa da própria", async () => {
      const casa = await createList(OWNER, { name: "Casa" });
      await createList(OWNER, { name: "Compras" });

      await expect(
        renameList(OWNER, casa.id, { name: "compras" }),
      ).rejects.toBeInstanceOf(ListNameTakenError);
      await expect(
        renameList(OWNER, casa.id, { name: "CASA" }),
      ).resolves.toMatchObject({ name: "CASA" });
    });
  });

  describe("deleteList", () => {
    it("exclui a lista e solta as tarefas dela, abertas e concluídas, renovando updatedAt", async () => {
      const casa = await createList(OWNER, { name: "Casa" });
      const compras = await createList(OWNER, { name: "Compras" });
      const open = await createTask(OWNER, {
        title: "aberta",
        listId: casa.id,
      });
      const done = await createTask(OWNER, {
        title: "concluída",
        listId: casa.id,
      });
      await completeTask(OWNER, done.id);
      const other = await createTask(OWNER, {
        title: "de outra lista",
        listId: compras.id,
      });
      const openBefore = await backdateTask(open.id);
      const doneBefore = await backdateTask(done.id);
      const otherBefore = await backdateTask(other.id);

      const deleted = await deleteList(OWNER, casa.id);

      expect(deleted).toMatchObject({ id: casa.id });
      expect((await rawList(casa.id)).deletedAt).toBeInstanceOf(Date);
      expect(await getList(OWNER, casa.id)).toBeNull();
      expect(names(await listLists(OWNER))).toEqual(["Compras"]);

      const openRow = await rawTask(open.id);
      const doneRow = await rawTask(done.id);
      expect(openRow.listId).toBeNull();
      expect(doneRow.listId).toBeNull();
      expect(openRow.updatedAt.getTime()).toBeGreaterThan(openBefore.getTime());
      expect(doneRow.updatedAt.getTime()).toBeGreaterThan(doneBefore.getTime());

      const otherRow = await rawTask(other.id);
      expect(otherRow.listId).toBe(compras.id);
      expect(otherRow.updatedAt).toEqual(otherBefore);
    });

    it("não muda nada com lista inexistente, excluída ou de outro usuário", async () => {
      const theirs = await createList(OTHER, { name: "Casa" });
      const item = await createTask(OTHER, { title: "x", listId: theirs.id });
      const gone = await createList(OWNER, { name: "Velha" });
      await deleteList(OWNER, gone.id);

      expect(await deleteList(OWNER, theirs.id)).toBeNull();
      expect(await deleteList(OWNER, gone.id)).toBeNull();
      expect(await deleteList(OWNER, "nao-existe")).toBeNull();
      expect(await renameList(OWNER, theirs.id, { name: "y" })).toBeNull();

      expect((await rawList(theirs.id)).deletedAt).toBeNull();
      expect((await rawTask(item.id)).listId).toBe(theirs.id);
    });
  });

  describe("countListTasks", () => {
    it("conta as abertas e as concluídas da lista, sem as excluídas", async () => {
      const casa = await createList(OWNER, { name: "Casa" });
      await createTask(OWNER, { title: "aberta", listId: casa.id });
      const done = await createTask(OWNER, { title: "feita", listId: casa.id });
      await completeTask(OWNER, done.id);
      const removed = await createTask(OWNER, { title: "x", listId: casa.id });
      await deleteTask(OWNER, removed.id);
      await createTask(OWNER, { title: "sem lista" });

      expect(await countListTasks(OWNER, casa.id)).toBe(2);
    });

    it("devolve null para lista de outro usuário ou excluída", async () => {
      const theirs = await createList(OTHER, { name: "Casa" });
      const gone = await createList(OWNER, { name: "Velha" });
      await deleteList(OWNER, gone.id);

      expect(await countListTasks(OWNER, theirs.id)).toBeNull();
      expect(await countListTasks(OWNER, gone.id)).toBeNull();
    });
  });

  it("excluir o usuário apaga as listas dele", async () => {
    await createList(OTHER, { name: "Casa" });
    await getDb().delete(user).where(eq(user.id, OTHER));

    expect(await getDb().select().from(taskList)).toEqual([]);
  });
});

// SPEC-70: listas para a API de leitura.
describe("listListsForApi", () => {
  beforeEach(async () => {
    await resetAuthTables();
    await getDb()
      .insert(user)
      .values([
        { id: OWNER, name: "Dono", email: "dono@exemplo.com" },
        { id: OTHER, name: "Outro", email: "outro@exemplo.com" },
      ]);
  });

  async function setUpdatedSecondsAgo(id: string, seconds: number) {
    await getDb()
      .update(taskList)
      .set({ updatedAt: sql`now() - make_interval(secs => ${seconds})` })
      .where(eq(taskList.id, id));
  }

  async function dbSecondsAgo(seconds: number) {
    const [row] = await getDb().execute<{ at: Date | string }>(
      sql`select now() - make_interval(secs => ${seconds}) as at`,
    );
    return new Date(row.at);
  }

  // CA3: só as não excluídas, com os campos da API, por updatedAt.
  it("sem since, devolve as listas não excluídas do usuário, com os campos da API", async () => {
    const casa = await createList(OWNER, { name: "Casa" });
    const trabalho = await createList(OWNER, { name: "Trabalho" });
    const removed = await createList(OWNER, { name: "Excluída" });
    await deleteList(OWNER, removed.id);
    await createList(OTHER, { name: "Do outro" });
    await setUpdatedSecondsAgo(trabalho.id, 20);
    await setUpdatedSecondsAgo(casa.id, 10);

    const lists = await listListsForApi(OWNER, null);

    expect(names(lists)).toEqual(["Trabalho", "Casa"]);
    expect(Object.keys(lists[0]).sort()).toEqual([
      "archivedAt",
      "createdAt",
      "deletedAt",
      "id",
      "name",
      "updatedAt",
    ]);
    expect(lists[0]).toMatchObject({ id: trabalho.id, deletedAt: null });
  });

  // CA5: com since, só as alteradas depois, inclusive as excluídas.
  it("com since, devolve só as alteradas depois do instante, inclusive as excluídas", async () => {
    const old = await createList(OWNER, { name: "Antiga" });
    const renamed = await createList(OWNER, { name: "Renomear" });
    const removed = await createList(OWNER, { name: "Excluída" });
    for (const id of [old.id, renamed.id, removed.id]) {
      await setUpdatedSecondsAgo(id, 60);
    }
    const since = await dbSecondsAgo(30);

    await renameList(OWNER, renamed.id, { name: "Renomeada" });
    await deleteList(OWNER, removed.id);

    const lists = await listListsForApi(OWNER, since);

    expect(names(lists).sort()).toEqual(["Excluída", "Renomeada"]);
    expect(
      lists.find((item) => item.id === removed.id)?.deletedAt,
    ).toBeInstanceOf(Date);
    expect(lists.find((item) => item.id === renamed.id)?.deletedAt).toBeNull();
  });

  // CA7: nada de outro usuário, nem os excluídos.
  it("nunca devolve listas de outro usuário, com ou sem since", async () => {
    const since = await dbSecondsAgo(30);
    await createList(OTHER, { name: "Do outro" });
    const removed = await createList(OTHER, { name: "Do outro excluída" });
    await deleteList(OTHER, removed.id);

    expect(await listListsForApi(OWNER, null)).toEqual([]);
    expect(await listListsForApi(OWNER, since)).toEqual([]);
  });
});

// #182
describe("arquivar listas", () => {
  beforeEach(async () => {
    await resetAuthTables();
    await getDb()
      .insert(user)
      .values([
        { id: OWNER, name: "Dono", email: "dono@exemplo.com" },
        { id: OTHER, name: "Outro", email: "outro@exemplo.com" },
      ]);
  });

  it("arquiva e desarquiva sem mexer nas tarefas da lista", async () => {
    const casa = await createList(OWNER, { name: "Casa" });
    const open = await createTask(OWNER, { title: "Aberta", listId: casa.id });
    const done = await createTask(OWNER, { title: "Feita", listId: casa.id });
    await completeTask(OWNER, done.id);
    const before = [await rawTask(open.id), await rawTask(done.id)];

    const archived = await setListArchived(OWNER, casa.id, true);

    expect(archived?.archivedAt).toBeInstanceOf(Date);
    expect([await rawTask(open.id), await rawTask(done.id)]).toEqual(before);

    const restored = await setListArchived(OWNER, casa.id, false);

    expect(restored?.archivedAt).toBeNull();
    expect([await rawTask(open.id), await rawTask(done.id)]).toEqual(before);
  });

  it("continua na listagem, com archivedAt, e aparece no 'alterados desde'", async () => {
    const casa = await createList(OWNER, { name: "Casa" });
    const since = await backdateList(casa.id);

    await setListArchived(OWNER, casa.id, true);

    const [listed] = await listLists(OWNER);
    expect(listed.archivedAt).toBeInstanceOf(Date);
    const [changed] = await listListsForApi(OWNER, since);
    expect(changed.archivedAt).toEqual(listed.archivedAt);
  });

  it("arquivar de novo mantém a data do primeiro arquivamento", async () => {
    const casa = await createList(OWNER, { name: "Casa" });
    const first = await setListArchived(OWNER, casa.id, true);

    const second = await setListArchived(OWNER, casa.id, true);

    expect(second?.archivedAt).toEqual(first?.archivedAt);
  });

  it("o nome de uma arquivada continua ocupado", async () => {
    const casa = await createList(OWNER, { name: "Casa" });
    await setListArchived(OWNER, casa.id, true);

    await expect(createList(OWNER, { name: "casa" })).rejects.toThrow(
      ListNameTakenError,
    );
  });

  it("não arquiva lista de outro usuário nem excluída", async () => {
    const casa = await createList(OWNER, { name: "Casa" });
    const removed = await createList(OWNER, { name: "Excluída" });
    await deleteList(OWNER, removed.id);

    expect(await setListArchived(OTHER, casa.id, true)).toBeNull();
    expect(await setListArchived(OWNER, removed.id, true)).toBeNull();
    expect((await rawList(casa.id)).archivedAt).toBeNull();
  });
});
