import { readFileSync } from "node:fs";

import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getDb } from "@/db";
import { task, user } from "@/db/schema";
import {
  ListNotFoundError,
  archiveList,
  createList,
  deleteList,
} from "@/lib/lists/service";
import { addDays } from "@/lib/agenda/dates";
import { resetAuthTables } from "@/test/db";

import { addChecklistItem, setChecklistItemDone } from "./checklist";

import {
  completeTask,
  completeTaskForApi,
  completeTaskWithNext,
  countInboxTasks,
  countOpenTasksByList,
  createTask,
  deleteCompletedInList,
  deleteTask,
  duplicateTask,
  getTask,
  listOverdueTasks,
  listTasks,
  listTasksForApi,
  listTasksInRange,
  reopenTask,
  reorderTask,
  searchTasks,
  sortTasksByDueTime,
  updateTask,
} from "./service";
import { todayInSaoPaulo } from "./format";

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

  describe("duplicateTask", () => {
    async function seedOriginal() {
      const list = await createList(OWNER, { name: "Casa" });
      const original = await createTask(OWNER, {
        title: "Feira",
        description: "Frutas",
        dueDate: "2026-11-20",
        dueTime: "08:30",
        listId: list.id,
        priority: "high",
        repeat: "weekly",
        reminders: [60],
      });
      const first = (await addChecklistItem(OWNER, original.id, "Maçã"))!;
      await addChecklistItem(OWNER, original.id, "Pera");
      await setChecklistItemDone(OWNER, first[0].id, true);
      return { list, original };
    }

    it("#198 CA2 e CA3: copia os campos e o checklist desmarcado, sem lembretes nem repetição", async () => {
      const { list, original } = await seedOriginal();

      const copy = await duplicateTask(OWNER, original.id);

      expect(copy).toMatchObject({
        title: "Feira (cópia)",
        description: "Frutas",
        dueDate: "2026-11-20",
        dueTime: "08:30",
        listId: list.id,
        priority: "high",
        repeat: null,
        repeatUntil: null,
        completedAt: null,
        reminders: [],
      });
      expect(copy?.id).not.toBe(original.id);
      expect(copy?.checklist.map((i) => [i.text, i.done])).toEqual([
        ["Maçã", false],
        ["Pera", false],
      ]);
      expect((await getTask(OWNER, copy!.id))?.reminders).toEqual([]);
    });

    it("#201 CA1 e CA2: de lista arquivada, a cópia nasce sem lista e a original fica", async () => {
      const { list, original } = await seedOriginal();
      await archiveList(OWNER, list.id);
      const before = await getTask(OWNER, original.id);

      const copy = await duplicateTask(OWNER, original.id);

      expect(copy?.listId).toBeNull();
      expect(await getTask(OWNER, original.id)).toEqual(before);
      expect(before?.listId).toBe(list.id);
    });

    it("#201 CA3: de lista ativa, a cópia herda a lista", async () => {
      const { list, original } = await seedOriginal();
      const copy = await duplicateTask(OWNER, original.id);
      expect(copy?.listId).toBe(list.id);
    });

    it("#201 CA4: sem lista, a cópia nasce sem lista", async () => {
      const original = await createTask(OWNER, { title: "Solta" });
      const copy = await duplicateTask(OWNER, original.id);
      expect(copy?.listId).toBeNull();
    });

    it("#198 CA3: sem checklist, a cópia fica sem itens", async () => {
      const original = await createTask(OWNER, { title: "Ler" });
      const copy = await duplicateTask(OWNER, original.id);
      expect(copy?.checklist).toEqual([]);
    });

    it("#198 CA4: a original não muda e a cópia de uma concluída nasce aberta", async () => {
      const { original } = await seedOriginal();
      await completeTask(OWNER, original.id);
      const before = await getTask(OWNER, original.id);

      const copy = await duplicateTask(OWNER, original.id);

      expect(copy?.completedAt).toBeNull();
      expect(await getTask(OWNER, original.id)).toEqual(before);
      expect(before?.checklist).toHaveLength(2);
      expect(before?.reminders).toEqual([60]);
    });

    it("#198: a cópia vai para o fim do grupo e o título respeita o limite", async () => {
      const original = await createTask(OWNER, {
        title: "x".repeat(200),
        dueDate: "2026-11-20",
      });
      const copy = await duplicateTask(OWNER, original.id);

      expect(copy?.title).toHaveLength(200);
      expect(copy?.title.endsWith(" (cópia)")).toBe(true);
      const [a, b] = [await rawTask(original.id), await rawTask(copy!.id)];
      expect(b.position).toBeGreaterThan(a.position);
    });

    it("#198 CA6: tarefa inexistente, excluída ou de outro usuário não cria nada", async () => {
      const mine = await createTask(OWNER, { title: "Minha" });
      const deleted = await createTask(OWNER, { title: "Apagada" });
      await deleteTask(OWNER, deleted.id);

      expect(await duplicateTask(OTHER, mine.id)).toBeNull();
      expect(await duplicateTask(OWNER, deleted.id)).toBeNull();
      expect(
        await duplicateTask(OWNER, "00000000-0000-4000-8000-000000000000"),
      ).toBeNull();
      expect(await getDb().select().from(task)).toHaveLength(2);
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

  // SPEC-51: tarefas recorrentes. "Hoje" é sábado, 07/11/2026.
  describe("tarefas recorrentes", () => {
    const TODAY = "2026-11-07";

    async function openTasks() {
      return listTasks(OWNER, { status: "open" });
    }

    it("CA3: concluir cria a próxima com os mesmos campos e lembretes e tira a regra da concluída", async () => {
      const list = await createList(OWNER, { name: "Casa" });
      // 02/11/2026 é segunda-feira.
      const weekly = await createTask(OWNER, {
        title: "Levar o lixo",
        description: "Reciclável também",
        dueDate: "2026-11-02",
        dueTime: "19:00",
        listId: list.id,
        repeat: "weekly",
        reminders: [15, 1440],
      });

      const completed = await completeTask(OWNER, weekly.id, TODAY);

      expect(completed).toMatchObject({
        id: weekly.id,
        repeat: null,
        repeatUntil: null,
      });
      expect(completed?.completedAt).toBeInstanceOf(Date);

      const open = await openTasks();
      expect(open).toHaveLength(1);
      expect(open[0]).toMatchObject({
        title: "Levar o lixo",
        description: "Reciclável também",
        dueDate: "2026-11-09",
        dueTime: "19:00",
        listId: list.id,
        repeat: "weekly",
        repeatUntil: null,
        completedAt: null,
        reminders: [1440, 15],
      });
      expect(open[0].id).not.toBe(weekly.id);
    });

    it("CA4: concluir, reabrir e concluir de novo deixa uma tarefa nova só", async () => {
      const daily = await createTask(OWNER, {
        title: "Meditar",
        dueDate: "2026-11-05",
        repeat: "daily",
      });

      await completeTask(OWNER, daily.id, TODAY);
      const reopened = await reopenTask(OWNER, daily.id);
      expect(reopened).toMatchObject({ repeat: null, completedAt: null });
      await completeTask(OWNER, daily.id, TODAY);

      const series = (await openTasks()).filter((item) => item.repeat);
      expect(series).toHaveLength(1);
      expect(series[0].dueDate).toBe(TODAY);
    });

    it("CA4: duas conclusões simultâneas criam uma tarefa nova só", async () => {
      const daily = await createTask(OWNER, {
        title: "Beber água",
        dueDate: TODAY,
        repeat: "daily",
      });

      const results = await Promise.all([
        completeTask(OWNER, daily.id, TODAY),
        completeTask(OWNER, daily.id, TODAY),
      ]);

      expect(results.every((item) => item?.completedAt)).toBe(true);
      const open = await openTasks();
      expect(open).toHaveLength(1);
      expect(open[0].dueDate).toBe("2026-11-08");
    });

    it("CA5: concluir a última ocorrência antes do Até não cria tarefa", async () => {
      const weekly = await createTask(OWNER, {
        title: "Aula",
        dueDate: "2026-11-09",
        repeat: "weekly",
        repeatUntil: "2026-11-15",
      });

      const completed = await completeTask(OWNER, weekly.id, TODAY);

      expect(completed).toMatchObject({ repeat: null, repeatUntil: null });
      expect(await openTasks()).toEqual([]);
    });

    it("CA5: concluir uma tarefa sem regra continua como antes", async () => {
      const plain = await createTask(OWNER, {
        title: "Comprar pão",
        dueDate: "2026-11-02",
      });

      const completed = await completeTask(OWNER, plain.id, TODAY);

      expect(completed?.completedAt).toBeInstanceOf(Date);
      expect(await openTasks()).toEqual([]);
    });

    it("CA6: cria e edita com a regra, e tirar a data tira a regra", async () => {
      const created = await createTask(OWNER, {
        title: "Regar",
        dueDate: "2026-11-09",
        repeat: "weekly",
        repeatUntil: "2026-12-20",
      });
      expect(created).toMatchObject({
        repeat: "weekly",
        repeatUntil: "2026-12-20",
      });

      const monthly = await updateTask(OWNER, created.id, {
        dueDate: "2026-11-09",
        repeat: "monthly",
        repeatUntil: null,
      });
      expect(monthly).toMatchObject({ repeat: "monthly", repeatUntil: null });

      const kept = await updateTask(OWNER, created.id, { title: "Regar tudo" });
      expect(kept).toMatchObject({ repeat: "monthly" });

      const undated = await updateTask(OWNER, created.id, { dueDate: null });
      expect(undated).toMatchObject({
        dueDate: null,
        repeat: null,
        repeatUntil: null,
      });
    });

    it("CA6: o Até sem regra é gravado como null na criação", async () => {
      const created = await createTask(OWNER, {
        title: "Regar",
        dueDate: "2026-11-09",
        repeat: null,
        repeatUntil: "2026-12-20",
      });
      expect(created.repeatUntil).toBeNull();
    });

    it.each([
      ["repetição sem data", { repeat: "daily", dueDate: null }],
      [
        "Até sem repetição",
        { repeat: null, repeatUntil: "2026-12-20", dueDate: "2026-11-09" },
      ],
      [
        "Até antes da data",
        { repeat: "daily", repeatUntil: "2026-11-01", dueDate: "2026-11-09" },
      ],
    ])("CA6: o banco recusa %s", async (_, values) => {
      await expect(
        getDb()
          .insert(task)
          .values({
            userId: OWNER,
            title: "Inválida",
            ...(values as Partial<typeof task.$inferInsert>),
          }),
      ).rejects.toThrow();
    });
  });

  describe("listTasks", () => {
    it("ordena as abertas por data (sem data no fim) e, no dia, pela posição manual (SPEC-125)", async () => {
      // Criadas fora de ordem de propósito: cada uma entra no fim do seu grupo.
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
      const done = await createTask(OWNER, {
        title: "concluída",
        dueDate: "2026-11-01",
      });
      await completeTask(OWNER, done.id);

      expect(titles(await listTasks(OWNER, { status: "open" }))).toEqual([
        "dia 10 às 14:00",
        "dia 10 sem hora 1",
        "dia 10 às 09:00",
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

  describe("searchTasks", () => {
    // SPEC-72, CA2.
    it("acha pelo título e pela descrição, sem diferença de maiúsculas nem de acentos, nos dois sentidos", async () => {
      await createTask(OWNER, {
        title: "Reunião com o síndico",
        dueDate: "2026-11-20",
      });
      await createTask(OWNER, {
        title: "Ligar",
        description: "sobre a reuniao",
      });
      await createTask(OWNER, { title: "REUNIAO de condomínio" });
      const done = await createTask(OWNER, { title: "Ata da reunião" });
      await completeTask(OWNER, done.id);
      await createTask(OWNER, { title: "Comprar pão" });
      const gone = await createTask(OWNER, { title: "Reunião excluída" });
      await deleteTask(OWNER, gone.id);
      await createTask(OTHER, { title: "Reunião de outro usuário" });

      const plain = await searchTasks(OWNER, "reuniao");
      expect(titles(plain.open)).toEqual([
        "Reunião com o síndico",
        "Ligar",
        "REUNIAO de condomínio",
      ]);
      expect(titles(plain.completed)).toEqual(["Ata da reunião"]);

      // O texto buscado chega normalizado; "condominio" acha "condomínio".
      expect(titles((await searchTasks(OWNER, "condominio")).open)).toEqual([
        "REUNIAO de condomínio",
      ]);
    });

    // SPEC-72, CA4.
    it("trata % e _ como os próprios caracteres", async () => {
      await createTask(OWNER, { title: "Desconto de 50%" });
      await createTask(OWNER, { title: "500 reais" });
      await createTask(OWNER, { title: "arquivo a_b" });
      await createTask(OWNER, { title: "axb" });

      expect(titles((await searchTasks(OWNER, "50%")).open)).toEqual([
        "Desconto de 50%",
      ]);
      expect(titles((await searchTasks(OWNER, "a_b")).open)).toEqual([
        "arquivo a_b",
      ]);
    });
  });

  // SPEC-71, CA5.
  describe("caixa de entrada", () => {
    it("traz só as tarefas sem lista e sem data do usuário, abertas ou concluídas", async () => {
      const casa = await createList(OWNER, { name: "Casa" });
      await createTask(OWNER, { title: "solta" });
      await createTask(OWNER, {
        title: "sem lista com data",
        dueDate: "2026-11-20",
      });
      await createTask(OWNER, { title: "com lista sem data", listId: casa.id });
      await createTask(OWNER, {
        title: "com lista e data",
        listId: casa.id,
        dueDate: "2026-11-20",
      });
      const done = await createTask(OWNER, { title: "solta concluída" });
      await completeTask(OWNER, done.id);
      const gone = await createTask(OWNER, { title: "excluída" });
      await deleteTask(OWNER, gone.id);
      await createTask(OTHER, { title: "de outro usuário" });

      expect(
        titles(await listTasks(OWNER, { status: "open", inbox: true })),
      ).toEqual(["solta"]);
      expect(
        titles(await listTasks(OWNER, { status: "completed", inbox: true })),
      ).toEqual(["solta concluída"]);
      // O inbox ignora o listId.
      expect(
        titles(
          await listTasks(OWNER, {
            status: "open",
            inbox: true,
            listId: casa.id,
          }),
        ),
      ).toEqual(["solta"]);
      // O "Sem lista" continua trazendo as sem lista com data.
      expect(
        titles(await listTasks(OWNER, { status: "open", listId: null })),
      ).toEqual(["sem lista com data", "solta"]);
    });

    // #140, CA1: o número do menu.
    it("countInboxTasks conta só as abertas, sem lista e sem data, do usuário", async () => {
      expect(await countInboxTasks(OWNER)).toBe(0);

      const casa = await createList(OWNER, { name: "Casa" });
      await createTask(OWNER, { title: "solta 1" });
      await createTask(OWNER, { title: "solta 2" });
      await createTask(OWNER, { title: "com data", dueDate: "2026-11-20" });
      await createTask(OWNER, { title: "com lista", listId: casa.id });
      const done = await createTask(OWNER, { title: "concluída" });
      await completeTask(OWNER, done.id);
      const gone = await createTask(OWNER, { title: "excluída" });
      await deleteTask(OWNER, gone.id);
      await createTask(OTHER, { title: "de outro usuário" });

      expect(await countInboxTasks(OWNER)).toBe(2);
      expect(await countInboxTasks(OTHER)).toBe(1);
    });

    it("countInboxTasks acompanha a tarefa que entra e sai da caixa de entrada", async () => {
      const casa = await createList(OWNER, { name: "Casa" });
      const item = await createTask(OWNER, { title: "solta" });
      const listed = await createTask(OWNER, {
        title: "na lista",
        listId: casa.id,
      });
      expect(await countInboxTasks(OWNER)).toBe(1);

      await updateTask(OWNER, item.id, { dueDate: "2026-11-20" });
      expect(await countInboxTasks(OWNER)).toBe(0);

      await updateTask(OWNER, item.id, { dueDate: null });
      expect(await countInboxTasks(OWNER)).toBe(1);

      await completeTask(OWNER, item.id);
      expect(await countInboxTasks(OWNER)).toBe(0);

      await reopenTask(OWNER, item.id);
      expect(await countInboxTasks(OWNER)).toBe(1);

      // Excluir a lista devolve à caixa de entrada as tarefas dela sem data.
      await deleteList(OWNER, casa.id);
      expect((await getTask(OWNER, listed.id))?.listId).toBeNull();
      expect(await countInboxTasks(OWNER)).toBe(2);
    });

    // #147, CA1: só as abertas, não excluídas, do usuário e da própria lista.
    it("countOpenTasksByList conta as pendentes de cada lista do usuário", async () => {
      const casa = await createList(OWNER, { name: "Casa" });
      const vazia = await createList(OWNER, { name: "Vazia" });
      const deOutro = await createList(OTHER, { name: "Casa do outro" });

      expect(await countOpenTasksByList(OWNER)).toEqual({});

      await createTask(OWNER, { title: "aberta 1", listId: casa.id });
      await createTask(OWNER, {
        title: "aberta 2",
        listId: casa.id,
        dueDate: "2026-11-20",
      });
      const done = await createTask(OWNER, {
        title: "concluída",
        listId: casa.id,
      });
      await completeTask(OWNER, done.id);
      const gone = await createTask(OWNER, {
        title: "excluída",
        listId: casa.id,
      });
      await deleteTask(OWNER, gone.id);
      await createTask(OWNER, { title: "sem lista" });
      await createTask(OTHER, { title: "de outro", listId: deOutro.id });

      const counts = await countOpenTasksByList(OWNER);
      expect(counts).toEqual({ [casa.id]: 2 });
      expect(counts[vazia.id] ?? 0).toBe(0);
      expect(await countOpenTasksByList(OTHER)).toEqual({ [deOutro.id]: 1 });
    });

    // #147, CA2: uma chamada devolve a contagem de todas as listas de uma vez.
    it("countOpenTasksByList devolve todas as listas numa única chamada", async () => {
      const casa = await createList(OWNER, { name: "Casa" });
      const trabalho = await createList(OWNER, { name: "Trabalho" });
      const compras = await createList(OWNER, { name: "Compras" });
      await createTask(OWNER, { title: "c1", listId: casa.id });
      await createTask(OWNER, { title: "t1", listId: trabalho.id });
      await createTask(OWNER, { title: "t2", listId: trabalho.id });
      await createTask(OWNER, { title: "t3", listId: trabalho.id });
      const moved = await createTask(OWNER, { title: "c2", listId: casa.id });
      await updateTask(OWNER, moved.id, { listId: compras.id });

      const select = vi.spyOn(getDb(), "select");
      try {
        expect(await countOpenTasksByList(OWNER)).toEqual({
          [casa.id]: 1,
          [trabalho.id]: 3,
          [compras.id]: 1,
        });
        expect(select).toHaveBeenCalledTimes(1);
      } finally {
        select.mockRestore();
      }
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

  // SPEC-121: a conclusão com a próxima da série, usada pela API.
  describe("completeTaskWithNext", () => {
    const TODAY = "2026-11-23";

    async function taskCount() {
      const rows = await getDb()
        .select()
        .from(task)
        .where(eq(task.userId, OWNER));
      return rows.length;
    }

    it("CA7: devolve a concluída sem regra e a próxima com a data seguinte e os lembretes", async () => {
      const list = await createList(OWNER, { name: "Casa" });
      // 20/11/2026 é sexta-feira.
      const weekly = await createTask(OWNER, {
        title: "Feira",
        description: "Frutas",
        dueDate: "2026-11-20",
        dueTime: "08:30",
        listId: list.id,
        repeat: "weekly",
        reminders: [60],
      });

      const result = await completeTaskWithNext(OWNER, weekly.id, TODAY);

      expect(result?.task).toMatchObject({
        id: weekly.id,
        repeat: null,
        repeatUntil: null,
      });
      expect(result?.task.completedAt).toBeInstanceOf(Date);
      expect(result?.next).toMatchObject({
        title: "Feira",
        description: "Frutas",
        dueDate: "2026-11-27",
        dueTime: "08:30",
        listId: list.id,
        repeat: "weekly",
        completedAt: null,
        reminders: [60],
      });
      expect(result?.next?.id).not.toBe(weekly.id);
      const stored = await getTask(OWNER, result!.next!.id);
      expect(stored?.reminders).toEqual([60]);
    });

    it("CA8: no fim do repeatUntil conclui sem próxima e sem tarefa nova", async () => {
      const weekly = await createTask(OWNER, {
        title: "Curso",
        dueDate: "2026-11-20",
        repeat: "weekly",
        repeatUntil: "2026-11-20",
      });

      const result = await completeTaskWithNext(OWNER, weekly.id, TODAY);

      expect(result?.task.completedAt).toBeInstanceOf(Date);
      expect(result?.next).toBeNull();
      expect(await taskCount()).toBe(1);
    });

    it("tarefa simples volta com next null", async () => {
      const plain = await createTask(OWNER, { title: "Pão" });

      const result = await completeTaskWithNext(OWNER, plain.id, TODAY);

      expect(result?.task.completedAt).toBeInstanceOf(Date);
      expect(result?.next).toBeNull();
    });

    it("CA9: concluir de novo mantém o completedAt e devolve next null", async () => {
      const daily = await createTask(OWNER, {
        title: "Ler",
        dueDate: "2026-11-20",
        repeat: "daily",
      });
      const first = await completeTaskWithNext(OWNER, daily.id, TODAY);

      const again = await completeTaskWithNext(OWNER, daily.id, TODAY);

      expect(again?.task.completedAt).toEqual(first?.task.completedAt);
      expect(again?.next).toBeNull();
      expect(await taskCount()).toBe(2);
    });

    it("CA11: com dueDate diferente do vencimento devolve null e não muda nada", async () => {
      const weekly = await createTask(OWNER, {
        title: "Feira",
        dueDate: "2026-11-20",
        repeat: "weekly",
      });
      const undated = await createTask(OWNER, { title: "Sem data" });
      const before = await rawTask(weekly.id);

      expect(
        await completeTaskWithNext(OWNER, weekly.id, TODAY, "2026-11-27"),
      ).toBeNull();
      expect(
        await completeTaskWithNext(OWNER, undated.id, TODAY, "2026-11-20"),
      ).toBeNull();
      expect(await rawTask(weekly.id)).toEqual(before);
      expect((await rawTask(undated.id)).completedAt).toBeNull();
      expect(await taskCount()).toBe(2);

      const done = await completeTaskWithNext(
        OWNER,
        weekly.id,
        TODAY,
        "2026-11-20",
      );
      expect(done?.next?.dueDate).toBe("2026-11-27");
    });

    it("CA14: duas conclusões simultâneas criam uma próxima só", async () => {
      const weekly = await createTask(OWNER, {
        title: "Feira",
        dueDate: "2026-11-20",
        repeat: "weekly",
      });

      const results = await Promise.all([
        completeTaskWithNext(OWNER, weekly.id, TODAY),
        completeTaskWithNext(OWNER, weekly.id, TODAY),
      ]);

      const nexts = results.map((item) => item?.next ?? null);
      expect(nexts.filter((item) => item !== null)).toHaveLength(1);
      expect(nexts.filter((item) => item === null)).toHaveLength(1);
      expect(await taskCount()).toBe(2);
    });

    it("completeTaskForApi devolve os campos da API, sem lembretes", async () => {
      const weekly = await createTask(OWNER, {
        title: "Feira",
        dueDate: "2026-11-20",
        repeat: "weekly",
        reminders: [60],
      });

      const result = await completeTaskForApi(OWNER, weekly.id, null, TODAY);

      const keys = [
        "completedAt",
        "createdAt",
        "deletedAt",
        "description",
        "dueDate",
        "dueTime",
        "id",
        "listId",
        "priority",
        "repeat",
        "repeatUntil",
        "title",
        "updatedAt",
      ];
      expect(Object.keys(result!.data).sort()).toEqual(keys);
      expect(Object.keys(result!.next!).sort()).toEqual(keys);
      expect(result?.data.deletedAt).toBeNull();
      expect(result?.next?.dueDate).toBe("2026-11-27");
      expect(
        await completeTaskForApi(OTHER, weekly.id, null, TODAY),
      ).toBeNull();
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
    it("devolve as abertas vencidas antes de hoje, por vencimento e, no mesmo dia, pela ordem manual", async () => {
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

      // A hora não ordena (SPEC-128): vale a posição, e a tarefa nova entra no fim do dia.
      expect(titles(result)).toEqual([
        "Anteontem 10h",
        "Anteontem sem hora",
        "Ontem",
      ]);
    });
  });
});

// SPEC-70: tarefas para a API de leitura.
describe("listTasksForApi", () => {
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
      .update(task)
      .set({ updatedAt: sql`now() - make_interval(secs => ${seconds})` })
      .where(eq(task.id, id));
  }

  async function dbSecondsAgo(seconds: number) {
    const [row] = await getDb().execute<{ at: Date | string }>(
      sql`select now() - make_interval(secs => ${seconds}) as at`,
    );
    return new Date(row.at);
  }

  // CA4: as abertas e as concluídas, com os 12 campos e sem lembretes.
  it("sem since, devolve as tarefas não excluídas do usuário, com os campos da API", async () => {
    const open = await createTask(OWNER, {
      title: "Aberta",
      description: "detalhe",
      dueDate: "2026-11-10",
      dueTime: "09:30",
      repeat: "weekly",
      repeatUntil: "2026-12-31",
      reminders: [10],
    });
    const done = await createTask(OWNER, { title: "Concluída" });
    await completeTask(OWNER, done.id);
    const removed = await createTask(OWNER, { title: "Excluída" });
    await deleteTask(OWNER, removed.id);
    await createTask(OTHER, { title: "Do outro" });
    await setUpdatedSecondsAgo(open.id, 20);
    await setUpdatedSecondsAgo(done.id, 10);

    const tasks = await listTasksForApi(OWNER, null);

    expect(titles(tasks)).toEqual(["Aberta", "Concluída"]);
    expect(Object.keys(tasks[0]).sort()).toEqual([
      "completedAt",
      "createdAt",
      "deletedAt",
      "description",
      "dueDate",
      "dueTime",
      "id",
      "listId",
      "priority",
      "repeat",
      "repeatUntil",
      "title",
      "updatedAt",
    ]);
    expect(tasks[0]).toMatchObject({
      id: open.id,
      description: "detalhe",
      dueDate: "2026-11-10",
      dueTime: "09:30",
      listId: null,
      repeat: "weekly",
      repeatUntil: "2026-12-31",
      completedAt: null,
      deletedAt: null,
    });
    expect(tasks[1].completedAt).toBeInstanceOf(Date);
    expect(tasks[1].deletedAt).toBeNull();
  });

  // CA5: com since, só as alteradas depois, inclusive as excluídas.
  it("com since, devolve só as alteradas depois do instante, inclusive as excluídas", async () => {
    const old = await createTask(OWNER, { title: "Antiga" });
    const changed = await createTask(OWNER, { title: "Alterada" });
    const removed = await createTask(OWNER, { title: "Excluída" });
    await setUpdatedSecondsAgo(old.id, 60);
    await setUpdatedSecondsAgo(changed.id, 60);
    await setUpdatedSecondsAgo(removed.id, 60);
    const since = await dbSecondsAgo(30);

    await updateTask(OWNER, changed.id, { title: "Alterada de novo" });
    await deleteTask(OWNER, removed.id);

    const tasks = await listTasksForApi(OWNER, since);

    expect(titles(tasks).sort()).toEqual(["Alterada de novo", "Excluída"]);
    expect(
      tasks.find((item) => item.id === removed.id)?.deletedAt,
    ).toBeInstanceOf(Date);
    expect(tasks.find((item) => item.id === changed.id)?.deletedAt).toBeNull();
  });

  it("com since, traz a tarefa solta pela exclusão da lista, com listId nulo", async () => {
    const list = await createList(OWNER, { name: "Casa" });
    const item = await createTask(OWNER, { title: "Lavar", listId: list.id });
    await setUpdatedSecondsAgo(item.id, 60);
    const since = await dbSecondsAgo(30);

    await deleteList(OWNER, list.id);

    const tasks = await listTasksForApi(OWNER, since);
    expect(tasks).toHaveLength(1);
    expect(tasks[0]).toMatchObject({
      id: item.id,
      listId: null,
      deletedAt: null,
    });
  });

  // CA7: nada de outro usuário, nem os excluídos.
  it("nunca devolve tarefas de outro usuário, com ou sem since", async () => {
    const since = await dbSecondsAgo(30);
    await createTask(OTHER, { title: "Do outro" });
    const removed = await createTask(OTHER, { title: "Do outro excluída" });
    await deleteTask(OTHER, removed.id);

    expect(await listTasksForApi(OWNER, null)).toEqual([]);
    expect(await listTasksForApi(OWNER, since)).toEqual([]);
  });

  it("ordena por updatedAt crescente e depois pelo id", async () => {
    const a = await createTask(OWNER, { title: "A" });
    const b = await createTask(OWNER, { title: "B" });
    const c = await createTask(OWNER, { title: "C" });
    await setUpdatedSecondsAgo(c.id, 30);
    await getDb()
      .update(task)
      .set({ updatedAt: sql`timestamptz '2026-11-08 12:00:00+00'` })
      .where(sql`${task.id} in (${a.id}, ${b.id})`);

    const ids = (await listTasksForApi(OWNER, null)).map((item) => item.id);

    expect(ids).toEqual([...[a.id, b.id].sort(), c.id]);
  });
});

// SPEC-80: ocorrências futuras das tarefas recorrentes, com o intervalo.
describe("listTasksForApi com intervalo", () => {
  const today = todayInSaoPaulo();
  const range = { from: today, to: addDays(today, 27) };

  beforeEach(async () => {
    await resetAuthTables();
    await getDb()
      .insert(user)
      .values([
        { id: OWNER, name: "Dono", email: "dono@exemplo.com" },
        { id: OTHER, name: "Outro", email: "outro@exemplo.com" },
      ]);
  });

  function virtuals<T extends { virtual: boolean }>(items: T[]): T[] {
    return items.filter((item) => item.virtual);
  }

  // CA9.
  it("traz as linhas reais com virtual false e as semanas seguintes da semanal", async () => {
    const weekly = await createTask(OWNER, {
      title: "Regar as plantas",
      dueDate: today,
      dueTime: "08:00",
      repeat: "weekly",
    });
    const plain = await createTask(OWNER, { title: "Comum" });
    await createTask(OTHER, {
      title: "Do outro",
      dueDate: today,
      repeat: "daily",
    });

    const items = (await listTasksForApi(OWNER, null, range)) as Array<
      Record<string, unknown> & { virtual: boolean }
    >;

    expect(items.slice(0, 2).map((item) => [item.id, item.virtual])).toEqual(
      expect.arrayContaining([
        [weekly.id, false],
        [plain.id, false],
      ]),
    );
    expect(items).toHaveLength(5);
    expect(virtuals(items)).toEqual(
      [7, 14, 21].map((days) => ({
        id: weekly.id,
        title: "Regar as plantas",
        description: null,
        dueDate: addDays(today, days),
        dueTime: "08:00",
        listId: null,
        priority: "medium",
        repeat: "weekly",
        repeatUntil: null,
        completedAt: null,
        createdAt: weekly.createdAt,
        updatedAt: weekly.updatedAt,
        deletedAt: null,
        virtual: true,
      })),
    );
  });

  // CA10.
  it("respeita o Até, pula as datas antes de hoje e ignora concluída, excluída e sem regra", async () => {
    await createTask(OWNER, {
      title: "Até amanhã",
      dueDate: today,
      repeat: "daily",
      repeatUntil: addDays(today, 2),
    });
    await createTask(OWNER, {
      title: "Atrasada",
      dueDate: addDays(today, -15),
      repeat: "weekly",
    });
    const done = await createTask(OWNER, {
      title: "Concluída",
      dueDate: today,
      repeat: "monthly",
    });
    await completeTask(OWNER, done.id);
    const removed = await createTask(OWNER, {
      title: "Excluída",
      dueDate: today,
      repeat: "daily",
    });
    await deleteTask(OWNER, removed.id);
    await createTask(OWNER, { title: "Sem regra", dueDate: today });

    const items = (await listTasksForApi(OWNER, null, range)) as Array<{
      title: string;
      dueDate: string | null;
      virtual: boolean;
      completedAt: Date | null;
    }>;
    const found = virtuals(items).map((item) => [item.title, item.dueDate]);

    expect(found.filter(([title]) => title === "Até amanhã")).toEqual([
      ["Até amanhã", addDays(today, 1)],
      ["Até amanhã", addDays(today, 2)],
    ]);
    // Venceu há 15 dias: o próximo mesmo dia da semana, não antes de hoje, é daqui a 6 dias.
    expect(found.filter(([title]) => title === "Atrasada")).toEqual([
      ["Atrasada", addDays(today, 6)],
      ["Atrasada", addDays(today, 13)],
      ["Atrasada", addDays(today, 20)],
      ["Atrasada", addDays(today, 27)],
    ]);
    // A concluída perde a regra; a nova tarefa aberta, com o mês seguinte, cai fora do intervalo.
    expect(found.filter(([title]) => title === "Concluída")).toEqual([]);
    expect(
      found.filter(([title]) => ["Excluída", "Sem regra"].includes(title!)),
    ).toEqual([]);
    expect(virtuals(items).map((item) => item.dueDate)).toEqual(
      [...virtuals(items).map((item) => item.dueDate)].sort(),
    );
  });

  // CA10: com desde, só das tarefas que vieram entre as linhas reais.
  it("com desde, só traz as virtuais das recorrentes alteradas", async () => {
    const old = await createTask(OWNER, {
      title: "Antiga",
      dueDate: today,
      repeat: "daily",
    });
    await getDb()
      .update(task)
      .set({ updatedAt: sql`now() - interval '1 hour'` })
      .where(eq(task.id, old.id));
    const since = new Date(Date.now() - 30 * 60_000);
    const fresh = await createTask(OWNER, {
      title: "Nova",
      dueDate: today,
      repeat: "weekly",
    });

    const items = (await listTasksForApi(OWNER, since, range)) as Array<{
      id: string;
      virtual: boolean;
    }>;

    expect(
      items.filter((item) => !item.virtual).map((item) => item.id),
    ).toEqual([fresh.id]);
    expect(new Set(virtuals(items).map((item) => item.id))).toEqual(
      new Set([fresh.id]),
    );
    expect(virtuals(items)).toHaveLength(3);
  });

  // CA8.
  it("sem intervalo, não acrescenta o campo virtual", async () => {
    await createTask(OWNER, {
      title: "Semanal",
      dueDate: today,
      repeat: "weekly",
    });
    const items = await listTasksForApi(OWNER, null, null);
    expect(items).toHaveLength(1);
    expect(items[0]).not.toHaveProperty("virtual");
  });
});

// SPEC-125: ordem manual das tarefas abertas em /tarefas.
describe("ordem manual", () => {
  beforeEach(async () => {
    await resetAuthTables();
    await getDb()
      .insert(user)
      .values([
        { id: OWNER, name: "Dono", email: "dono@exemplo.com" },
        { id: OTHER, name: "Outro", email: "outro@exemplo.com" },
      ]);
  });

  const DAY = "2026-12-10";

  async function add(
    title: string,
    dueDate: string | null = DAY,
    extra: { dueTime?: string; listId?: string } = {},
  ) {
    return createTask(OWNER, { title, dueDate, ...extra });
  }

  async function openTitles(input: { listId?: string | null } = {}) {
    return titles(await listTasks(OWNER, { status: "open", ...input }));
  }

  async function positions() {
    const rows = await getDb()
      .select({ id: task.id, position: task.position })
      .from(task);
    return new Map(rows.map((row) => [row.id, row.position]));
  }

  it("CA1: o preenchimento da migração reproduz a ordem de antes (data, sem hora antes, criação)", async () => {
    await add("dia 10 às 14:00", DAY, { dueTime: "14:00" });
    await add("dia 10 sem hora 1");
    await add("dia 10 às 09:00", DAY, { dueTime: "09:00" });
    await add("sem data 1", null);
    await add("dia 10 sem hora 2");
    await add("dia 11 às 08:00", "2026-12-11", { dueTime: "08:00" });
    await add("sem data 2", null);
    const done = await add("concluída");
    await completeTask(OWNER, done.id);
    await createTask(OTHER, { title: "de outro", dueDate: DAY });

    // As linhas como ficam logo depois do ADD COLUMN: todas com a posição 0.
    await getDb().update(task).set({ position: 0 });
    const migration = readFileSync("drizzle/0014_task_position.sql", "utf8");
    const backfill = migration
      .split("--> statement-breakpoint")
      .map((statement) =>
        statement
          .split("\n")
          .filter((line) => !line.startsWith("--"))
          .join("\n")
          .trim(),
      )
      .find((statement) => statement.startsWith("UPDATE"));
    expect(backfill).toBeDefined();
    await getDb().execute(sql.raw(backfill!));

    expect(await openTitles()).toEqual([
      "dia 10 sem hora 1",
      "dia 10 sem hora 2",
      "dia 10 às 09:00",
      "dia 10 às 14:00",
      "dia 11 às 08:00",
      "sem data 1",
      "sem data 2",
    ]);
    // A concluída fica com 0: só recebe uma posição ao ser reaberta.
    expect((await rawTask(done.id)).position).toBe(0);
  });

  it("CA7: dentro do dia, a posição manual passa por cima da hora e fica gravada", async () => {
    const early = await add("às 08:00", DAY, { dueTime: "08:00" });
    await add("sem hora");
    const late = await add("às 15:00", DAY, { dueTime: "15:00" });

    expect(
      await reorderTask(OWNER, {
        id: late.id,
        targetId: early.id,
        placement: "before",
      }),
    ).toBe(true);

    expect(await openTitles()).toEqual(["às 15:00", "às 08:00", "sem hora"]);
  });

  it("move para depois do alvo e renumera o grupo de 0 a n-1", async () => {
    const a = await add("A");
    const b = await add("B");
    const c = await add("C");
    const d = await add("D");

    expect(
      await reorderTask(OWNER, {
        id: a.id,
        targetId: c.id,
        placement: "after",
      }),
    ).toBe(true);

    expect(await openTitles()).toEqual(["B", "C", "A", "D"]);
    const after = await positions();
    expect([b, c, a, d].map((item) => after.get(item.id))).toEqual([
      0, 1, 2, 3,
    ]);
  });

  it("CA6: recusa alvo de outro grupo, concluído, excluído, de outro usuário, inexistente ou a própria tarefa, sem mudar nada", async () => {
    const a = await add("A");
    const b = await add("B");
    const otherDay = await add("outro dia", "2026-12-11");
    const noDate = await add("sem data", null);
    const done = await add("concluída");
    await completeTask(OWNER, done.id);
    const removed = await add("excluída");
    await deleteTask(OWNER, removed.id);
    const foreign = await createTask(OTHER, {
      title: "de outro",
      dueDate: DAY,
    });
    const before = await positions();

    for (const targetId of [
      otherDay.id,
      noDate.id,
      done.id,
      removed.id,
      foreign.id,
      "nao-existe",
    ]) {
      expect(
        await reorderTask(OWNER, { id: b.id, targetId, placement: "before" }),
      ).toBe(false);
    }
    expect(
      await reorderTask(OWNER, {
        id: b.id,
        targetId: b.id,
        placement: "after",
      }),
    ).toBe(false);
    // A tarefa movida também precisa ser do usuário, aberta e não excluída.
    for (const id of [foreign.id, done.id, removed.id]) {
      expect(
        await reorderTask(OWNER, { id, targetId: a.id, placement: "before" }),
      ).toBe(false);
    }
    expect(
      await reorderTask(OTHER, {
        id: b.id,
        targetId: a.id,
        placement: "before",
      }),
    ).toBe(false);

    expect(await positions()).toEqual(before);
    expect(await openTitles()).toEqual(["A", "B", "outro dia", "sem data"]);
  });

  it("reordena também o grupo das tarefas sem data", async () => {
    const first = await add("primeira", null);
    await add("segunda", null);
    const third = await add("terceira", null);

    await reorderTask(OWNER, {
      id: third.id,
      targetId: first.id,
      placement: "before",
    });

    expect(await openTitles()).toEqual(["terceira", "primeira", "segunda"]);
  });

  it("CA8: com o filtro de lista, a tarefa movida fica junto do alvo também em Todas, e as outras listas mantêm a ordem", async () => {
    const work = await createList(OWNER, { name: "Trabalho" });
    const a = await add("A trabalho", DAY, { listId: work.id });
    await add("x casa");
    const b = await add("B trabalho", DAY, { listId: work.id });
    await add("y casa");
    const c = await add("C trabalho", DAY, { listId: work.id });

    expect(await openTitles({ listId: work.id })).toEqual([
      "A trabalho",
      "B trabalho",
      "C trabalho",
    ]);

    // Na visão filtrada, C é solta logo depois de A.
    await reorderTask(OWNER, { id: c.id, targetId: a.id, placement: "after" });

    expect(await openTitles({ listId: work.id })).toEqual([
      "A trabalho",
      "C trabalho",
      "B trabalho",
    ]);
    expect(await openTitles()).toEqual([
      "A trabalho",
      "C trabalho",
      "x casa",
      "B trabalho",
      "y casa",
    ]);

    // E B é solta antes de A.
    await reorderTask(OWNER, { id: b.id, targetId: a.id, placement: "before" });
    expect(await openTitles()).toEqual([
      "B trabalho",
      "A trabalho",
      "C trabalho",
      "x casa",
      "y casa",
    ]);
  });

  it("CA9: tarefa nova entra no fim do grupo do vencimento, não importa a hora, inclusive sem data", async () => {
    const first = await add("primeira", DAY, { dueTime: "15:00" });
    const second = await add("segunda");
    await reorderTask(OWNER, {
      id: second.id,
      targetId: first.id,
      placement: "before",
    });
    await add("nova às 08:00", DAY, { dueTime: "08:00" });
    await add("sem data 1", null);
    await add("sem data 2", null);

    expect(await openTitles()).toEqual([
      "segunda",
      "primeira",
      "nova às 08:00",
      "sem data 1",
      "sem data 2",
    ]);
  });

  it("CA10: mudar a data põe a tarefa no fim do novo grupo; tirar a data, no fim das sem data", async () => {
    const moving = await add("muda", "2026-12-09");
    await add("A");
    await add("B");
    await add("sem data", null);

    await updateTask(OWNER, moving.id, { dueDate: DAY });
    expect(await openTitles()).toEqual(["A", "B", "muda", "sem data"]);

    await updateTask(OWNER, moving.id, { dueDate: null });
    expect(await openTitles()).toEqual(["A", "B", "sem data", "muda"]);
  });

  it("CA10: editar hora, título, lista, repetição ou lembretes, ou salvar a mesma data, mantém a posição", async () => {
    const list = await createList(OWNER, { name: "Casa" });
    const a = await add("A", DAY, { dueTime: "09:00" });
    await add("B");
    await add("C");
    const expected = ["A", "B", "C"];

    await updateTask(OWNER, a.id, { dueDate: DAY, dueTime: "23:00" });
    expect(await openTitles()).toEqual(expected);
    await updateTask(OWNER, a.id, { title: "A" });
    await updateTask(OWNER, a.id, { listId: list.id });
    await updateTask(OWNER, a.id, {
      dueDate: DAY,
      repeat: "weekly",
      repeatUntil: null,
    });
    await updateTask(OWNER, a.id, {
      dueDate: DAY,
      dueTime: "23:00",
      reminders: [30],
    });
    expect(await openTitles()).toEqual(expected);
  });

  it("CA11: a próxima de uma série recorrente entra no fim do grupo da nova data", async () => {
    const next = "2026-12-17";
    await add("já na data", next);
    const weekly = await createTask(OWNER, {
      title: "semanal",
      dueDate: DAY,
      repeat: "weekly",
    });
    await add("também na data", next);

    const result = await completeTaskWithNext(OWNER, weekly.id, DAY);
    expect(result?.next?.dueDate).toBe(next);

    expect(await openTitles()).toEqual([
      "já na data",
      "também na data",
      "semanal",
    ]);
  });

  it("CA11: reabrir uma tarefa a põe no fim do grupo; reabrir uma aberta não a move", async () => {
    const a = await add("A");
    const b = await add("B");
    await add("C");

    await completeTask(OWNER, a.id);
    await reopenTask(OWNER, a.id);
    expect(await openTitles()).toEqual(["B", "C", "A"]);

    await reopenTask(OWNER, b.id);
    expect(await openTitles()).toEqual(["B", "C", "A"]);
  });

  it("concluir ou excluir uma tarefa não muda a ordem das outras", async () => {
    const a = await add("A");
    await add("B");
    const c = await add("C");
    await add("D");

    await completeTask(OWNER, a.id);
    await deleteTask(OWNER, c.id);

    expect(await openTitles()).toEqual(["B", "D"]);
  });

  // SPEC-128: a ordem manual vale na agenda, nas atrasadas e na busca, dentro do mesmo dia.
  async function dragBefore(id: string, targetId: string) {
    await reorderTask(OWNER, { id, targetId, placement: "before" });
  }

  it("SPEC-128 CA1: listTasksInRange usa a ordem manual no dia, com as concluídas no fim", async () => {
    const early = await add("tarefa 08:00", DAY, { dueTime: "08:00" });
    const late = await add("tarefa 15:00", DAY, { dueTime: "15:00" });
    const done = await add("concluída");
    await add("outro dia", "2026-12-11");
    await completeTask(OWNER, done.id);
    await dragBefore(late.id, early.id);

    expect(titles(await listTasksInRange(OWNER, DAY, "2026-12-11"))).toEqual([
      "tarefa 15:00",
      "tarefa 08:00",
      "concluída",
      "outro dia",
    ]);
  });

  it("SPEC-128 CA2: listOverdueTasks ordena por vencimento e reordenar muda só o dia", async () => {
    const a = await add("A", "2026-12-08");
    const b = await add("B", "2026-12-08");
    await add("C", "2026-12-09");
    await add("D", "2026-12-09");
    expect(titles(await listOverdueTasks(OWNER, DAY))).toEqual([
      "A",
      "B",
      "C",
      "D",
    ]);

    await dragBefore(b.id, a.id);

    expect(titles(await listOverdueTasks(OWNER, DAY))).toEqual([
      "B",
      "A",
      "C",
      "D",
    ]);
  });

  it("SPEC-128 CA3: a busca ordena por vencimento e pela ordem manual; concluídas pela conclusão", async () => {
    await add("busca sem data", null);
    const first = await add("busca primeira");
    const second = await add("busca segunda");
    await add("busca outro dia", "2026-12-09");
    const doneA = await add("busca concluída A");
    const doneB = await add("busca concluída B");
    await completeTask(OWNER, doneA.id);
    await completeTask(OWNER, doneB.id);
    await dragBefore(second.id, first.id);

    const result = await searchTasks(OWNER, "busca");

    expect(titles(result.open)).toEqual([
      "busca outro dia",
      "busca segunda",
      "busca primeira",
      "busca sem data",
    ]);
    expect(titles(result.completed)).toEqual([
      "busca concluída B",
      "busca concluída A",
    ]);
  });

  it("SPEC-128 CA5: concluídas ficam abaixo das abertas, a mais recente primeiro; reabrir põe no fim das abertas", async () => {
    const open = await add("aberta");
    const doneA = await add("concluída A");
    const doneB = await add("concluída B");
    await completeTask(OWNER, doneA.id);
    await completeTask(OWNER, doneB.id);

    expect(titles(await listTasksInRange(OWNER, DAY, DAY))).toEqual([
      "aberta",
      "concluída B",
      "concluída A",
    ]);

    await reopenTask(OWNER, doneA.id);

    expect(open.title).toBe("aberta");
    expect(titles(await listTasksInRange(OWNER, DAY, DAY))).toEqual([
      "aberta",
      "concluída A",
      "concluída B",
    ]);
  });

  it("SPEC-128 CA6: a API mantém a ordem por updatedAt e id e não expõe a posição", async () => {
    const early = await add("tarefa 08:00", DAY, { dueTime: "08:00" });
    const late = await add("tarefa 15:00", DAY, { dueTime: "15:00" });
    await dragBefore(late.id, early.id);

    const api = await listTasksForApi(OWNER, null);
    expect(api.map((item) => item.id)).toEqual([early.id, late.id]);
    expect(api[0]).not.toHaveProperty("position");
  });

  it("CA15: reordenar não muda o updatedAt de nenhuma tarefa", async () => {
    const a = await add("A");
    const b = await add("B");
    const c = await add("C");
    const before = await Promise.all(
      [a, b, c].map(async (item) => (await rawTask(item.id)).updatedAt),
    );

    await reorderTask(OWNER, { id: c.id, targetId: a.id, placement: "before" });

    const after = await Promise.all(
      [a, b, c].map(async (item) => (await rawTask(item.id)).updatedAt),
    );
    expect(after).toEqual(before);
    expect(await openTitles()).toEqual(["C", "A", "B"]);
  });
});

describe("ordenar por data e hora", () => {
  beforeEach(async () => {
    await resetAuthTables();
    await getDb()
      .insert(user)
      .values([
        { id: OWNER, name: "Dono", email: "dono@exemplo.com" },
        { id: OTHER, name: "Outro", email: "outro@exemplo.com" },
      ]);
  });

  const DAY = "2026-12-10";

  async function add(
    title: string,
    dueDate: string | null = DAY,
    extra: { dueTime?: string } = {},
  ) {
    return createTask(OWNER, { title, dueDate, ...extra });
  }

  async function openTitles() {
    return titles(await listTasks(OWNER, { status: "open" }));
  }

  it("CA5: ordena cada dia pela hora (00:00 primeiro), com as sem hora no fim e a ordem manual nos empates", async () => {
    await add("15:00", DAY, { dueTime: "15:00" });
    await add("sem hora 1");
    await add("08:00", DAY, { dueTime: "08:00" });
    await add("sem hora 2");
    await add("00:00", DAY, { dueTime: "00:00" });
    await add("08:00 de novo", DAY, { dueTime: "08:00" });
    await add("dia 11 às 09:00", "2026-12-11", { dueTime: "09:00" });
    await add("dia 11 sem hora", "2026-12-11");
    await add("sem data", null);

    expect(await sortTasksByDueTime(OWNER)).toBeGreaterThan(0);

    expect(await openTitles()).toEqual([
      "00:00",
      "08:00",
      "08:00 de novo",
      "15:00",
      "sem hora 1",
      "sem hora 2",
      "dia 11 às 09:00",
      "dia 11 sem hora",
      "sem data",
    ]);
  });

  it("CA6: ordena atrasadas e todas as listas, sem mudar sem data, concluídas, excluídas nem outro usuário", async () => {
    const listA = await createList(OWNER, { name: "Lista A" });
    const overdueLate = await add("atrasada 15:00", "2020-01-01", {
      dueTime: "15:00",
    });
    await createTask(OWNER, {
      title: "atrasada 08:00 na lista",
      dueDate: "2020-01-01",
      dueTime: "08:00",
      listId: listA.id,
    });
    const noDate1 = await add("sem data 1", null);
    const noDate2 = await add("sem data 2", null);
    const done = await add("concluída 07:00", DAY, { dueTime: "07:00" });
    await completeTask(OWNER, done.id);
    const gone = await add("excluída 06:00", DAY, { dueTime: "06:00" });
    await deleteTask(OWNER, gone.id);
    const other = await createTask(OTHER, {
      title: "de outro 06:00",
      dueDate: DAY,
      dueTime: "06:00",
    });
    const unchangedIds = [noDate1.id, noDate2.id, done.id, gone.id, other.id];
    const positionsOf = async () =>
      Promise.all(unchangedIds.map(async (id) => (await rawTask(id)).position));
    const before = await positionsOf();

    await sortTasksByDueTime(OWNER);

    expect(await openTitles()).toEqual([
      "atrasada 08:00 na lista",
      "atrasada 15:00",
      "sem data 1",
      "sem data 2",
    ]);
    expect((await rawTask(overdueLate.id)).position).toBe(1);
    expect(await positionsOf()).toEqual(before);
  });

  it("CA7: não muda updated_at, grava só as que mudam e devolve 0 na segunda chamada", async () => {
    const t1 = await add("15:00", DAY, { dueTime: "15:00" });
    const t2 = await add("08:00", DAY, { dueTime: "08:00" });
    const t3 = await add("20:00", DAY, { dueTime: "20:00" });
    const beforeUpdated = await Promise.all(
      [t1, t2, t3].map(async (item) => (await rawTask(item.id)).updatedAt),
    );

    // Só t1 e t2 mudam de posição (t3 continua na posição 2).
    expect(await sortTasksByDueTime(OWNER)).toBe(2);
    expect(await sortTasksByDueTime(OWNER)).toBe(0);

    const afterUpdated = await Promise.all(
      [t1, t2, t3].map(async (item) => (await rawTask(item.id)).updatedAt),
    );
    expect(afterUpdated).toEqual(beforeUpdated);
    expect(await openTitles()).toEqual(["08:00", "15:00", "20:00"]);
  });

  it("CA8: depois de ordenar, uma tarefa nova no mesmo dia entra no fim do dia", async () => {
    await add("15:00", DAY, { dueTime: "15:00" });
    await add("08:00", DAY, { dueTime: "08:00" });
    await sortTasksByDueTime(OWNER);

    await add("nova 06:00", DAY, { dueTime: "06:00" });

    expect(await openTitles()).toEqual(["08:00", "15:00", "nova 06:00"]);
  });
});

// #141: botão "Limpar concluídas" de uma lista.
describe("deleteCompletedInList", () => {
  beforeEach(async () => {
    await resetAuthTables();
    await getDb()
      .insert(user)
      .values([
        { id: OWNER, name: "Dono", email: "dono@exemplo.com" },
        { id: OTHER, name: "Outro", email: "outro@exemplo.com" },
      ]);
  });

  async function done(title: string, listId: string | null = null) {
    const created = await createTask(OWNER, { title, listId });
    await completeTask(OWNER, created.id);
    return created;
  }

  // Tudo o que deve ficar intacto, mais as duas concluídas da lista "Casa".
  async function scenario() {
    const casa = await createList(OWNER, { name: "Casa" });
    const compras = await createList(OWNER, { name: "Compras" });
    const theirList = await createList(OTHER, { name: "Casa" });

    const done1 = await done("concluída 1", casa.id);
    const done2 = await done("concluída 2", casa.id);
    const open = await createTask(OWNER, { title: "aberta", listId: casa.id });
    const otherList = await done("concluída de Compras", compras.id);
    const noList = await done("concluída sem lista");
    const alreadyDeleted = await done("já excluída", casa.id);
    await deleteTask(OWNER, alreadyDeleted.id);
    // Um deleted_at antigo e fixo, para conferir que não muda.
    const oldDeletedAt = new Date("2026-01-01T12:00:00Z");
    await getDb()
      .update(task)
      .set({ deletedAt: oldDeletedAt })
      .where(eq(task.id, alreadyDeleted.id));

    // Concluídas de outro usuário: na lista dele e, gravada direto no banco, na lista "Casa".
    const theirs = await createTask(OTHER, {
      title: "do outro",
      listId: theirList.id,
    });
    await completeTask(OTHER, theirs.id);
    const [theirsInCasa] = await getDb()
      .insert(task)
      .values({
        userId: OTHER,
        title: "do outro na Casa",
        listId: casa.id,
        completedAt: new Date("2026-11-01T12:00:00Z"),
      })
      .returning();

    return {
      casa,
      compras,
      theirList,
      done1,
      done2,
      open,
      untouched: [open, otherList, noList, theirs, theirsInCasa],
      alreadyDeleted,
      oldDeletedAt,
    };
  }

  it("CA5: exclui só as concluídas e não excluídas da lista do usuário, renovando updated_at, e devolve quantas", async () => {
    const s = await scenario();
    const ids = [s.done1.id, s.done2.id, ...s.untouched.map((t) => t.id)];
    for (const id of ids) await backdate(id);
    const before = new Map(
      await Promise.all(
        ids.map(async (id) => [id, await rawTask(id)] as const),
      ),
    );

    expect(await deleteCompletedInList(OWNER, s.casa.id)).toBe(2);

    for (const item of [s.done1, s.done2]) {
      const row = await rawTask(item.id);
      expect(row.deletedAt).toBeInstanceOf(Date);
      expect(row.updatedAt.getTime()).toBeGreaterThan(
        before.get(item.id)!.updatedAt.getTime(),
      );
    }
    for (const item of s.untouched) {
      expect(await rawTask(item.id)).toEqual(before.get(item.id));
    }
    expect((await rawTask(s.alreadyDeleted.id)).deletedAt).toEqual(
      s.oldDeletedAt,
    );
  });

  it("CA6: as excluídas somem de listTasks e da busca e aparecem com deletedAt no alterados desde", async () => {
    const s = await scenario();
    const [{ at }] = await getDb().execute<{ at: Date | string }>(
      sql`select now() as at`,
    );
    const since = new Date(at);

    await deleteCompletedInList(OWNER, s.casa.id);

    expect(
      await listTasks(OWNER, { status: "completed", listId: s.casa.id }),
    ).toEqual([]);
    expect(
      titles(await listTasks(OWNER, { status: "completed" })).sort(),
    ).toEqual(["concluída de Compras", "concluída sem lista"]);
    expect(
      titles(await listTasks(OWNER, { status: "open", listId: s.casa.id })),
    ).toEqual(["aberta"]);
    expect((await searchTasks(OWNER, "concluida")).completed).toHaveLength(2);
    expect(titles((await searchTasks(OWNER, "concluida 1")).completed)).toEqual(
      [],
    );

    const changed = await listTasksForApi(OWNER, since);
    for (const item of [s.done1, s.done2]) {
      const found = changed.find((row) => row.id === item.id);
      expect(found?.deletedAt).toBeInstanceOf(Date);
    }
    expect(
      (await listTasksForApi(OWNER, null)).map((row) => row.id),
    ).not.toContain(s.done1.id);
  });

  it("CA7: exclui as concluídas de uma série e mantém a tarefa aberta da série como estava", async () => {
    const casa = await createList(OWNER, { name: "Casa" });
    const TODAY = "2026-11-07";
    const first = await createTask(OWNER, {
      title: "Levar o lixo",
      dueDate: "2026-11-02",
      listId: casa.id,
      repeat: "weekly",
      repeatUntil: "2026-12-31",
    });
    await completeTask(OWNER, first.id, TODAY);
    const [second] = await listTasks(OWNER, { status: "open" });
    await completeTask(OWNER, second.id, TODAY);
    const [current] = await listTasks(OWNER, { status: "open" });
    await backdate(current.id);
    const openBefore = await rawTask(current.id);

    expect(await deleteCompletedInList(OWNER, casa.id)).toBe(2);

    expect((await rawTask(first.id)).deletedAt).toBeInstanceOf(Date);
    expect((await rawTask(second.id)).deletedAt).toBeInstanceOf(Date);
    const openAfter = await rawTask(current.id);
    expect(openAfter).toEqual(openBefore);
    expect(openAfter).toMatchObject({
      repeat: "weekly",
      repeatUntil: "2026-12-31",
      completedAt: null,
      deletedAt: null,
    });
  });

  it("CA8: recusa a lista vazia, inexistente, excluída ou de outro usuário sem excluir nada; sem concluídas devolve 0", async () => {
    const s = await scenario();
    const gone = await createList(OWNER, { name: "Velha" });
    await deleteList(OWNER, gone.id);

    for (const listId of ["", "nao-existe", gone.id, s.theirList.id]) {
      await expect(deleteCompletedInList(OWNER, listId)).rejects.toBeInstanceOf(
        ListNotFoundError,
      );
    }
    expect((await rawTask(s.done1.id)).deletedAt).toBeNull();
    expect((await rawTask(s.done2.id)).deletedAt).toBeNull();
    expect(
      (await listTasks(OTHER, { status: "completed" }))
        .map((t) => t.title)
        .sort(),
    ).toEqual(["do outro", "do outro na Casa"]);

    const empty = await createList(OWNER, { name: "Vazia" });
    await createTask(OWNER, { title: "aberta da vazia", listId: empty.id });
    expect(await deleteCompletedInList(OWNER, empty.id)).toBe(0);
  });
});

// #176: prioridade das tarefas.
describe("prioridade", () => {
  beforeEach(async () => {
    await resetAuthTables();
    await getDb()
      .insert(user)
      .values({ id: OWNER, name: "Dono", email: "dono@exemplo.com" });
  });

  const DAY = "2026-12-10";

  async function add(
    title: string,
    priority?: "high" | "medium" | "low",
    extra: { dueDate?: string | null; dueTime?: string } = {},
  ) {
    return createTask(OWNER, { title, priority, dueDate: DAY, ...extra });
  }

  async function openTitles() {
    return titles(await listTasks(OWNER, { status: "open" }));
  }

  it("CA2: sem prioridade a tarefa nasce média; com ela, grava a enviada", async () => {
    expect((await add("padrão")).priority).toBe("medium");
    expect((await add("alta", "high")).priority).toBe("high");
  });

  it("CA3: a edição sem prioridade a mantém; com ela, grava e renova updatedAt", async () => {
    const created = await add("Ler", "high");

    const moved = await updateTask(OWNER, created.id, {
      dueDate: "2026-12-11",
    });
    expect(moved?.priority).toBe("high");

    const before = await backdate(created.id);
    const updated = await updateTask(OWNER, created.id, { priority: "low" });
    expect(updated?.priority).toBe("low");
    expect(updated!.updatedAt.getTime()).toBeGreaterThan(before.getTime());
  });

  it("CA6: ordena as abertas por vencimento, prioridade e posição", async () => {
    await add("baixa", "low");
    await add("média", "medium");
    await add("alta", "high");
    await add("alta 2", "high");
    await add("alta de amanhã", "high", { dueDate: "2026-12-11" });
    await add("sem data baixa", "low", { dueDate: null });
    await add("sem data alta", "high", { dueDate: null });

    expect(await openTitles()).toEqual([
      "alta",
      "alta 2",
      "média",
      "baixa",
      "alta de amanhã",
      "sem data alta",
      "sem data baixa",
    ]);
    expect(
      titles(await listTasks(OWNER, { status: "open", inbox: true })),
    ).toEqual(["sem data alta", "sem data baixa"]);
  });

  it("CA6: as concluídas continuam pela conclusão mais recente", async () => {
    const high = await add("alta", "high");
    const low = await add("baixa", "low");
    await completeTask(OWNER, high.id);
    await getDb()
      .update(task)
      .set({ completedAt: sql`now() - interval '1 hour'` })
      .where(eq(task.id, high.id));
    await completeTask(OWNER, low.id);

    expect(titles(await listTasks(OWNER, { status: "completed" }))).toEqual([
      "baixa",
      "alta",
    ]);
  });

  it("CA7: a busca, a agenda e as atrasadas da agenda ignoram a prioridade", async () => {
    await add("item baixa", "low");
    await add("item média", "medium");
    await add("item alta", "high");
    const manual = ["item baixa", "item média", "item alta"];

    expect(titles((await searchTasks(OWNER, "item")).open)).toEqual(manual);
    expect(titles(await listTasksInRange(OWNER, DAY, DAY))).toEqual(manual);
    expect(titles(await listOverdueTasks(OWNER, "2026-12-20"))).toEqual(manual);
  });

  it("CA9: a reordenação recusa um alvo de outra prioridade, sem gravar nada", async () => {
    const first = await add("média 1");
    const high = await add("alta", "high");
    const second = await add("média 2");
    const positions = async () =>
      Promise.all(
        [first, high, second].map(
          async (item) => (await rawTask(item.id)).position,
        ),
      );

    expect(
      await reorderTask(OWNER, {
        id: second.id,
        targetId: high.id,
        placement: "before",
      }),
    ).toBe(false);
    expect(await positions()).toEqual([0, 1, 2]);

    expect(
      await reorderTask(OWNER, {
        id: second.id,
        targetId: first.id,
        placement: "before",
      }),
    ).toBe(true);
    expect(await positions()).toEqual([1, 2, 0]);
  });

  it("CA10: mudar a prioridade leva ao fim do grupo; repetir a mesma não move", async () => {
    const first = await add("primeira");
    await add("segunda");

    await updateTask(OWNER, first.id, { priority: "medium" });
    expect((await rawTask(first.id)).position).toBe(0);

    await updateTask(OWNER, first.id, { priority: "high" });
    expect((await rawTask(first.id)).position).toBe(2);
  });

  it("CA11: depois de ordenar por hora, a prioridade continua na frente", async () => {
    await add("média 08:00", "medium", { dueTime: "08:00" });
    await add("alta sem hora", "high");

    await sortTasksByDueTime(OWNER);

    expect(await openTitles()).toEqual(["alta sem hora", "média 08:00"]);
  });

  it("CA12 e CA13: a próxima da série e a API levam a prioridade", async () => {
    // A partir de hoje, porque as ocorrências virtuais são só as futuras.
    const today = todayInSaoPaulo();
    const weekly = await createTask(OWNER, {
      title: "Regar",
      priority: "high",
      dueDate: today,
      repeat: "weekly",
    });

    const listed = await listTasksForApi(OWNER, null, {
      from: today,
      to: addDays(today, 21),
    });
    expect(listed.length).toBeGreaterThan(1);
    expect(listed.every((item) => item.priority === "high")).toBe(true);

    const result = await completeTaskForApi(OWNER, weekly.id, null, today);
    expect(result?.data.priority).toBe("high");
    expect(result?.next?.priority).toBe("high");
  });
});
