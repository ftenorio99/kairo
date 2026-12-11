import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { getDb } from "@/db";
import { task, taskChecklistItem, user } from "@/db/schema";
import { createList } from "@/lib/lists/service";
import { resetAuthTables } from "@/test/db";

import {
  addChecklistItem,
  deleteChecklistItem,
  setChecklistItemDone,
} from "./checklist";
import {
  completeTask,
  completeTaskForApi,
  completeTaskWithNext,
  createTask,
  deleteCompletedInList,
  deleteTask,
  getTask,
  listTasks,
  listTasksForApi,
  reopenTask,
  searchTasks,
} from "./service";

const OWNER = "user-owner";
const OTHER = "user-other";
const TODAY = "2026-12-11";

async function newTask(title = "Mudança") {
  return (await createTask(OWNER, { title })).id;
}

async function addItems(taskId: string, ...texts: string[]) {
  let items = (await getTask(OWNER, taskId))!.checklist;
  for (const text of texts) {
    items = (await addChecklistItem(OWNER, taskId, text))!;
  }
  return items;
}

function summary(items: { text: string; done: boolean }[]) {
  return items.map(({ text, done }) => [text, done]);
}

// Todas as linhas gravadas da tarefa, inclusive as excluídas, na ordem de criação.
function rawItems(taskId: string) {
  return getDb()
    .select()
    .from(taskChecklistItem)
    .where(eq(taskChecklistItem.taskId, taskId))
    .orderBy(taskChecklistItem.position);
}

// Recua o updated_at da tarefa em um segundo e devolve o novo valor, para a escrita seguinte
// aparecer como posterior.
async function backdate(id: string) {
  const [row] = await getDb()
    .update(task)
    .set({ updatedAt: sql`${task.updatedAt} - interval '1 second'` })
    .where(eq(task.id, id))
    .returning();
  return row.updatedAt;
}

describe("checklist da tarefa", () => {
  beforeEach(async () => {
    await resetAuthTables();
    await getDb()
      .insert(user)
      .values([
        { id: OWNER, name: "Dono", email: "dono@exemplo.com" },
        { id: OTHER, name: "Outro", email: "outro@exemplo.com" },
      ]);
  });

  // CA1
  it("cria o item desmarcado no fim da lista", async () => {
    const id = await newTask();

    await addChecklistItem(OWNER, id, "Encaixotar");
    const items = await addChecklistItem(OWNER, id, "Chamar o frete");

    expect(summary(items!)).toEqual([
      ["Encaixotar", false],
      ["Chamar o frete", false],
    ]);
    expect((await getTask(OWNER, id))!.checklist).toEqual(items);
  });

  // CA4
  it("marca, desmarca e aceita repetir o mesmo valor", async () => {
    const id = await newTask();
    const [item] = await addItems(id, "Encaixotar");

    for (const done of [true, true, false, false]) {
      const items = await setChecklistItemDone(OWNER, item.id, done);
      expect(items).toEqual([{ ...item, done }]);
    }
  });

  // CA5
  it("mantém a ordem de criação depois de marcar, desmarcar e excluir", async () => {
    const id = await newTask();
    const [a, b] = await addItems(id, "A", "B", "C", "D");

    await setChecklistItemDone(OWNER, a.id, true);
    await setChecklistItemDone(OWNER, a.id, false);
    await deleteChecklistItem(OWNER, b.id);
    const items = await addItems(id, "E");

    expect(items.map((item) => item.text)).toEqual(["A", "C", "D", "E"]);
    const [listed] = await listTasks(OWNER, { status: "open" });
    expect(listed.checklist).toEqual(items);
    // O texto buscado chega normalizado: minúsculas e sem acentos.
    const { open } = await searchTasks(OWNER, "mudanca");
    expect(open[0].checklist).toEqual(items);
  });

  // CA7
  it("renova o updated_at da tarefa em toda mudança e fica fora da API", async () => {
    const id = await newTask();
    let before = await backdate(id);
    const expectTouched = async () => {
      const [changed] = await listTasksForApi(OWNER, before);
      expect(changed?.id).toBe(id);
      expect(changed).not.toHaveProperty("checklist");
      before = await backdate(id);
    };

    const [item] = (await addChecklistItem(OWNER, id, "Encaixotar"))!;
    await expectTouched();
    await setChecklistItemDone(OWNER, item.id, true);
    await expectTouched();
    await setChecklistItemDone(OWNER, item.id, true);
    await expectTouched();
    await setChecklistItemDone(OWNER, item.id, false);
    await expectTouched();
    await deleteChecklistItem(OWNER, item.id);
    await expectTouched();
  });

  // CA8
  it("não escreve nada em item ou tarefa que não é do usuário ou foi excluído", async () => {
    const id = await newTask();
    const [kept, removed] = await addItems(id, "Fica", "Sai");
    await deleteChecklistItem(OWNER, removed.id);
    const deletedTask = await newTask("Excluída");
    const [orphan] = await addItems(deletedTask, "Órfão");
    await deleteTask(OWNER, deletedTask);
    const before = await backdate(id);
    const rows = [...(await rawItems(id)), ...(await rawItems(deletedTask))];

    expect(await addChecklistItem(OTHER, id, "Intruso")).toBeNull();
    expect(await addChecklistItem(OWNER, deletedTask, "Tarde")).toBeNull();
    expect(await addChecklistItem(OWNER, "nao-existe", "Nada")).toBeNull();
    for (const [userId, itemId] of [
      [OTHER, kept.id],
      [OWNER, removed.id],
      [OWNER, orphan.id],
      [OWNER, "nao-existe"],
    ]) {
      expect(await setChecklistItemDone(userId, itemId, true)).toBeNull();
      expect(await deleteChecklistItem(userId, itemId)).toBeNull();
    }

    expect([...(await rawItems(id)), ...(await rawItems(deletedTask))]).toEqual(
      rows,
    );
    expect((await getTask(OWNER, id))!.updatedAt).toEqual(before);
  });

  // CA9
  it("exclui os itens junto com a tarefa", async () => {
    const id = await newTask();
    await addItems(id, "A", "B");
    const other = await newTask("Outra");
    await addItems(other, "C");

    await deleteTask(OWNER, id);

    expect((await rawItems(id)).map((row) => row.deletedAt)).toEqual([
      expect.any(Date),
      expect.any(Date),
    ]);
    expect((await rawItems(other))[0].deletedAt).toBeNull();
  });

  // CA9
  it("exclui os itens das tarefas apagadas por Limpar concluídas", async () => {
    const list = await createList(OWNER, { name: "Casa" });
    const done = (await createTask(OWNER, { title: "Feita", listId: list.id }))
      .id;
    const open = (await createTask(OWNER, { title: "Aberta", listId: list.id }))
      .id;
    await addItems(done, "A");
    await addItems(open, "B");
    await completeTask(OWNER, done);

    expect(await deleteCompletedInList(OWNER, list.id)).toBe(1);

    expect((await rawItems(done))[0].deletedAt).toEqual(expect.any(Date));
    expect((await rawItems(open))[0].deletedAt).toBeNull();
  });

  async function recurringWithItems() {
    const { id } = await createTask(OWNER, {
      title: "Faxina",
      dueDate: TODAY,
      repeat: "weekly",
    });
    const [, b, c] = await addItems(id, "A", "B", "C");
    await setChecklistItemDone(OWNER, b.id, true);
    await deleteChecklistItem(OWNER, c.id);
    await addItems(id, "D");
    return id;
  }

  const copied = [
    ["A", false],
    ["B", false],
    ["D", false],
  ];
  const original = [
    ["A", false],
    ["B", true],
    ["D", false],
  ];

  // CA10
  it("copia o checklist desmarcado para a próxima da série", async () => {
    const id = await recurringWithItems();

    const result = (await completeTaskWithNext(OWNER, id, TODAY))!;

    expect(summary(result.next!.checklist)).toEqual(copied);
    expect(summary(result.task.checklist)).toEqual(original);
    expect(summary((await getTask(OWNER, result.next!.id))!.checklist)).toEqual(
      copied,
    );
    expect(summary((await getTask(OWNER, id))!.checklist)).toEqual(original);
  });

  // CA10
  it("copia o checklist também na conclusão pela API", async () => {
    const id = await recurringWithItems();

    const result = (await completeTaskForApi(OWNER, id, null, TODAY))!;

    expect(summary((await getTask(OWNER, result.next!.id))!.checklist)).toEqual(
      copied,
    );
    expect(result.next).not.toHaveProperty("checklist");
  });

  // CA10 e CA11
  it("não liga os itens à conclusão da tarefa", async () => {
    const id = await newTask();
    const [a, b] = await addItems(id, "A", "B");

    await setChecklistItemDone(OWNER, a.id, true);
    await setChecklistItemDone(OWNER, b.id, true);
    expect((await getTask(OWNER, id))!.completedAt).toBeNull();

    await setChecklistItemDone(OWNER, b.id, false);
    const expected = [
      ["A", true],
      ["B", false],
    ];
    expect(summary((await completeTask(OWNER, id))!.checklist)).toEqual(
      expected,
    );
    expect(summary((await reopenTask(OWNER, id))!.checklist)).toEqual(expected);
    expect(await rawItems(id)).toHaveLength(2);
  });
});
