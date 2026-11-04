import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { getDb } from "@/db";
import { task, user } from "@/db/schema";
import { ListNotFoundError, createList, deleteList } from "@/lib/lists/service";
import { resetAuthTables } from "@/test/db";

import {
  completeTask,
  createTask,
  deleteTask,
  getTask,
  listOverdueTasks,
  listTasks,
  listTasksInRange,
  reopenTask,
  updateTask,
} from "./service";

const OWNER = "user-owner";
const OTHER = "user-other";

async function rawTask(id: string) {
  const [row] = await getDb().select().from(task).where(eq(task.id, id));
  return row;
}

// Recua o updated_at gravado em um segundo e devolve o novo valor. O banco guarda
// microssegundos e o Date só milissegundos: sem isso, duas escritas seguidas podem
// parecer simultâneas no teste.
async function backdate(id: string) {
  const [row] = await getDb()
    .update(task)
    .set({ updatedAt: sql`${task.updatedAt} - interval '1 second'` })
    .where(eq(task.id, id))
    .returning();
  return row.updatedAt;
}

function titles(tasks: { title: string }[]) {
  return tasks.map((item) => item.title);
}

describe("serviço de tarefas", () => {
  beforeEach(async () => {
    await resetAuthTables();
    await getDb()
      .insert(user)
      .values([
        { id: OWNER, name: "Dono", email: "dono@exemplo.com" },
        { id: OTHER, name: "Outro", email: "outro@exemplo.com" },
      ]);
  });

  describe("createTask", () => {
    it("grava a tarefa do usuário informado, aberta e com a hora em HH:MM", async () => {
      const created = await createTask(OWNER, {
        title: "Pagar a conta de luz",
        description: "Vence no dia 10",
        dueDate: "2026-11-10",
        dueTime: "09:30",
      });

      expect(created).toMatchObject({
        title: "Pagar a conta de luz",
        description: "Vence no dia 10",
        dueDate: "2026-11-10",
        dueTime: "09:30",
        completedAt: null,
      });
      expect(created.createdAt).toBeInstanceOf(Date);

      const row = await rawTask(created.id);
      expect(row.userId).toBe(OWNER);
      expect(row.deletedAt).toBeNull();
      expect(await getTask(OWNER, created.id)).toEqual(created);
    });

    it("grava só o título, com os opcionais nulos", async () => {
      const created = await createTask(OWNER, { title: "Ler" });
      expect(created).toMatchObject({
        description: null,
        dueDate: null,
        dueTime: null,
      });
    });

    it("o banco recusa hora sem data", async () => {
      await expect(
        getDb()
          .insert(task)
          .values({ userId: OWNER, title: "Ler", dueTime: "09:30" }),
      ).rejects.toMatchObject({
        cause: { constraint_name: "task_due_time_requires_date" },
      });
    });
  });

  describe("updateTask", () => {
    it("muda só os campos enviados e renova updatedAt", async () => {
      const created = await createTask(OWNER, {
        title: "Ler",
        description: "Capítulo 3",
        dueDate: "2026-11-10",
        dueTime: "09:30",
      });

      const before = await backdate(created.id);
      const updated = await updateTask(OWNER, created.id, {
        title: "Ler mais",
      });

      expect(updated).toMatchObject({
        title: "Ler mais",
        description: "Capítulo 3",
        dueDate: "2026-11-10",
        dueTime: "09:30",
      });
      expect(updated!.updatedAt.getTime()).toBeGreaterThan(before.getTime());
      expect(updated!.createdAt).toEqual(created.createdAt);
    });

    it("com dueDate null, limpa a data e a hora", async () => {
      const created = await createTask(OWNER, {
        title: "Ler",
        dueDate: "2026-11-10",
        dueTime: "09:30",
      });

      const updated = await updateTask(OWNER, created.id, { dueDate: null });

      expect(updated).toMatchObject({ dueDate: null, dueTime: null });
    });

    it("limpa a descrição com null", async () => {
      const created = await createTask(OWNER, {
        title: "Ler",
        description: "Capítulo 3",
      });
      const updated = await updateTask(OWNER, created.id, {
        description: null,
      });
      expect(updated!.description).toBeNull();
    });

    it("devolve null para uma tarefa que não existe", async () => {
      expect(await updateTask(OWNER, "nao-existe", { title: "x" })).toBeNull();
    });
  });

  describe("completeTask e reopenTask", () => {
    it("concluir duas vezes mantém a primeira data, e reabrir limpa", async () => {
      const created = await createTask(OWNER, { title: "Ler" });

      let before = await backdate(created.id);
      const first = await completeTask(OWNER, created.id);
      expect(first!.completedAt).toBeInstanceOf(Date);
      expect(first!.updatedAt.getTime()).toBeGreaterThan(before.getTime());

      before = await backdate(created.id);
      const second = await completeTask(OWNER, created.id);
      expect(second!.completedAt).toEqual(first!.completedAt);
      expect(second!.updatedAt.getTime()).toBeGreaterThan(before.getTime());

      before = await backdate(created.id);
      const reopened = await reopenTask(OWNER, created.id);
      expect(reopened!.completedAt).toBeNull();
      expect(reopened!.updatedAt.getTime()).toBeGreaterThan(before.getTime());
      expect(titles(await listTasks(OWNER, { status: "open" }))).toEqual([
        "Ler",
      ]);
    });
  });

  describe("deleteTask", () => {
    it("marca deletedAt e updatedAt, e a tarefa some e não aceita mais operações", async () => {
      const created = await createTask(OWNER, { title: "Ler" });
      const done = await createTask(OWNER, { title: "Feita" });
      await completeTask(OWNER, done.id);

      const before = await backdate(created.id);
      expect(await deleteTask(OWNER, created.id)).not.toBeNull();
      expect(await deleteTask(OWNER, done.id)).not.toBeNull();

      const row = await rawTask(created.id);
      expect(row.deletedAt).toBeInstanceOf(Date);
      expect(row.updatedAt.getTime()).toBeGreaterThan(before.getTime());

      expect(await listTasks(OWNER, { status: "open" })).toEqual([]);
      expect(await listTasks(OWNER, { status: "completed" })).toEqual([]);
      expect(await getTask(OWNER, created.id)).toBeNull();
      expect(await updateTask(OWNER, created.id, { title: "x" })).toBeNull();
      expect(await completeTask(OWNER, created.id)).toBeNull();
      expect(await reopenTask(OWNER, done.id)).toBeNull();
      expect(await deleteTask(OWNER, created.id)).toBeNull();
    });
  });

  describe("listTasks", () => {
    it("ordena as abertas por data (sem data no fim), sem hora antes de com hora, e pela criação", async () => {
      // Criadas fora de ordem de propósito.
      await createTask(OWNER, { title: "sem data 1" });
      await createTask(OWNER, {
        title: "dia 11 às 08:00",
        dueDate: "2026-11-11",
        dueTime: "08:00",
      });
      await createTask(OWNER, {
        title: "dia 10 às 14:00",
        dueDate: "2026-11-10",
        dueTime: "14:00",
      });
      await createTask(OWNER, {
        title: "dia 10 sem hora 1",
        dueDate: "2026-11-10",
      });
      await createTask(OWNER, {
        title: "dia 10 às 09:00",
        dueDate: "2026-11-10",
        dueTime: "09:00",
      });
      await createTask(OWNER, { title: "sem data 2" });
      await createTask(OWNER, {
        title: "dia 10 sem hora 2",
        dueDate: "2026-11-10",
      });
      const done = await createTask(OWNER, {
        title: "concluída",
        dueDate: "2026-11-01",
      });
      await completeTask(OWNER, done.id);

      expect(titles(await listTasks(OWNER, { status: "open" }))).toEqual([
        "dia 10 sem hora 1",
        "dia 10 sem hora 2",
        "dia 10 às 09:00",
        "dia 10 às 14:00",
        "dia 11 às 08:00",
        "sem data 1",
        "sem data 2",
      ]);
    });

    it("lista as concluídas da conclusão mais recente para a mais antiga", async () => {
      const first = await createTask(OWNER, { title: "primeira" });
      const second = await createTask(OWNER, { title: "segunda" });
      const third = await createTask(OWNER, { title: "terceira" });
      await createTask(OWNER, { title: "aberta" });

      await completeTask(OWNER, second.id);
      await completeTask(OWNER, first.id);
      await completeTask(OWNER, third.id);

      expect(titles(await listTasks(OWNER, { status: "completed" }))).toEqual([
        "terceira",
        "primeira",
        "segunda",
      ]);
    });
  });

  describe("listas", () => {
    it("cria e edita com listId, e updateTask sem listId mantém a lista", async () => {
      const casa = await createList(OWNER, { name: "Casa" });
      const compras = await createList(OWNER, { name: "Compras" });

      const created = await createTask(OWNER, {
        title: "Lavar",
        listId: casa.id,
      });
      expect(created.listId).toBe(casa.id);
      expect((await createTask(OWNER, { title: "solta" })).listId).toBeNull();

      expect(
        (await updateTask(OWNER, created.id, { title: "Lavar a louça" }))!
          .listId,
      ).toBe(casa.id);
      expect(
        (await updateTask(OWNER, created.id, { listId: compras.id }))!.listId,
      ).toBe(compras.id);
      expect(
        (await updateTask(OWNER, created.id, { listId: null }))!.listId,
      ).toBeNull();
    });

    it("recusa a lista de outro usuário, a excluída e a inexistente, sem gravar", async () => {
      const theirs = await createList(OTHER, { name: "Casa" });
      const gone = await createList(OWNER, { name: "Velha" });
      await deleteList(OWNER, gone.id);
      const mine = await createTask(OWNER, { title: "minha" });

      for (const listId of [theirs.id, gone.id, "nao-existe"]) {
        await expect(
          createTask(OWNER, { title: "x", listId }),
        ).rejects.toBeInstanceOf(ListNotFoundError);
        await expect(
          updateTask(OWNER, mine.id, { title: "mudou", listId }),
        ).rejects.toBeInstanceOf(ListNotFoundError);
      }

      expect(titles(await listTasks(OWNER, { status: "open" }))).toEqual([
        "minha",
      ]);
      expect((await rawTask(mine.id)).listId).toBeNull();
    });

    it("filtra por lista, por sem lista ou traz todas, mantendo a ordem", async () => {
      const casa = await createList(OWNER, { name: "Casa" });
      const compras = await createList(OWNER, { name: "Compras" });
      await createTask(OWNER, { title: "casa sem data", listId: casa.id });
      await createTask(OWNER, {
        title: "casa dia 10",
        dueDate: "2026-11-10",
        listId: casa.id,
      });
      await createTask(OWNER, { title: "compras", listId: compras.id });
      await createTask(OWNER, { title: "solta", dueDate: "2026-11-09" });
      const done = await createTask(OWNER, {
        title: "casa feita",
        listId: casa.id,
      });
      await completeTask(OWNER, done.id);
      await completeTask(
        OWNER,
        (await createTask(OWNER, { title: "solta feita" })).id,
      );
      await createTask(OTHER, { title: "do outro" });

      expect(
        titles(await listTasks(OWNER, { status: "open", listId: casa.id })),
      ).toEqual(["casa dia 10", "casa sem data"]);
      expect(
        titles(await listTasks(OWNER, { status: "open", listId: null })),
      ).toEqual(["solta"]);
      expect(titles(await listTasks(OWNER, { status: "open" }))).toEqual([
        "solta",
        "casa dia 10",
        "casa sem data",
        "compras",
      ]);
      expect(
        titles(
          await listTasks(OWNER, { status: "completed", listId: casa.id }),
        ),
      ).toEqual(["casa feita"]);
      expect(
        titles(await listTasks(OWNER, { status: "completed", listId: null })),
      ).toEqual(["solta feita"]);
    });
  });

  describe("isolamento entre usuários", () => {
    it("a tarefa de outro usuário não aparece e é tratada como não encontrada", async () => {
      const mine = await createTask(OWNER, { title: "minha" });
      const theirs = await createTask(OTHER, { title: "do outro" });
      await completeTask(
        OTHER,
        (await createTask(OTHER, { title: "feita" })).id,
      );

      expect(titles(await listTasks(OWNER, { status: "open" }))).toEqual([
        "minha",
      ]);
      expect(await listTasks(OWNER, { status: "completed" })).toEqual([]);

      expect(await getTask(OWNER, theirs.id)).toBeNull();
      expect(await updateTask(OWNER, theirs.id, { title: "x" })).toBeNull();
      expect(await completeTask(OWNER, theirs.id)).toBeNull();
      expect(await reopenTask(OWNER, theirs.id)).toBeNull();
      expect(await deleteTask(OWNER, theirs.id)).toBeNull();

      const untouched = await rawTask(theirs.id);
      expect(untouched).toMatchObject({
        title: "do outro",
        completedAt: null,
        deletedAt: null,
      });
      expect(await getTask(OWNER, mine.id)).not.toBeNull();
    });

    it("excluir o usuário apaga as tarefas dele", async () => {
      await createTask(OTHER, { title: "do outro" });
      await getDb().delete(user).where(eq(user.id, OTHER));

      const rows = await getDb().execute<{ count: number }>(
        sql`select count(*)::int as count from task where user_id = ${OTHER}`,
      );
      expect(rows[0].count).toBe(0);
    });
  });
});

describe("consultas da agenda", () => {
  beforeEach(async () => {
    await resetAuthTables();
    await getDb()
      .insert(user)
      .values([
        { id: OWNER, name: "Dono", email: "dono@exemplo.com" },
        { id: OTHER, name: "Outro", email: "outro@exemplo.com" },
      ]);
  });

  async function add(title: string, dueDate: string | null, dueTime?: string) {
    return createTask(OWNER, { title, dueDate, dueTime: dueTime ?? null });
  }

  describe("listTasksInRange", () => {
    it("devolve abertas e concluídas do intervalo, inclusive as pontas", async () => {
      await add("Antes", "2026-11-09");
      await add("Início", "2026-11-10", "09:00");
      const done = await add("Concluída", "2026-11-12");
      await completeTask(OWNER, done.id);
      await add("Fim", "2026-11-16");
      await add("Depois", "2026-11-17");
      await add("Sem data", null);
      const removed = await add("Excluída", "2026-11-11");
      await deleteTask(OWNER, removed.id);
      await createTask(OTHER, { title: "De outro", dueDate: "2026-11-11" });

      const result = await listTasksInRange(OWNER, "2026-11-10", "2026-11-16");

      expect(titles(result)).toEqual(["Início", "Concluída", "Fim"]);
      expect(result[1].completedAt).not.toBeNull();
    });
  });

  describe("listOverdueTasks", () => {
    it("devolve as abertas vencidas antes de hoje, por vencimento, sem hora antes", async () => {
      await add("Anteontem 10h", "2026-11-08", "10:00");
      await add("Anteontem sem hora", "2026-11-08");
      await add("Ontem", "2026-11-09");
      await add("Hoje", "2026-11-10");
      await add("Sem data", null);
      const done = await add("Concluída", "2026-11-07");
      await completeTask(OWNER, done.id);
      const removed = await add("Excluída", "2026-11-07");
      await deleteTask(OWNER, removed.id);
      await createTask(OTHER, { title: "De outro", dueDate: "2026-11-07" });

      const result = await listOverdueTasks(OWNER, "2026-11-10");

      expect(titles(result)).toEqual([
        "Anteontem sem hora",
        "Anteontem 10h",
        "Ontem",
      ]);
    });
  });
});
