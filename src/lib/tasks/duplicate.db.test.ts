import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { getDb } from "@/db";
import { task, user } from "@/db/schema";
import { createList } from "@/lib/lists/service";
import { resetAuthTables } from "@/test/db";

import { addChecklistItem, setChecklistItemDone } from "./checklist";
import { TITLE_MAX } from "./schema";
import {
  completeTask,
  createTask,
  deleteTask,
  duplicateTask,
  getTask,
  listTasks,
} from "./service";

const OWNER = "user-owner";
const OTHER = "user-other";

describe("duplicar tarefa (#197)", () => {
  beforeEach(async () => {
    await resetAuthTables();
    await getDb()
      .insert(user)
      .values([
        { id: OWNER, name: "Dono", email: "dono@exemplo.com" },
        { id: OTHER, name: "Outro", email: "outro@exemplo.com" },
      ]);
  });

  async function fullTask() {
    const list = await createList(OWNER, { name: "Casa" });
    const original = await createTask(OWNER, {
      title: "Pagar a conta",
      description: "Pelo aplicativo",
      listId: list.id,
      priority: "high",
      dueDate: "2026-12-20",
      dueTime: "09:30",
      reminders: [30],
    });
    return { list, original };
  }

  it("cria uma tarefa nova e aberta com os mesmos campos e o título acrescido", async () => {
    const { list, original } = await fullTask();

    const copy = await duplicateTask(OWNER, original.id);

    expect(copy).toMatchObject({
      title: "Pagar a conta (cópia)",
      description: "Pelo aplicativo",
      listId: list.id,
      priority: "high",
      dueDate: "2026-12-20",
      dueTime: "09:30",
      completedAt: null,
    });
    expect(copy!.id).not.toBe(original.id);
    expect(await getTask(OWNER, copy!.id)).toEqual(copy);
  });

  it("copia os itens do checklist desmarcados, na mesma ordem, e não os lembretes", async () => {
    const { original } = await fullTask();
    await addChecklistItem(OWNER, original.id, "Encaixotar");
    const items = (await addChecklistItem(
      OWNER,
      original.id,
      "Chamar o frete",
    ))!;
    await setChecklistItemDone(OWNER, items[0].id, true);

    const copy = await duplicateTask(OWNER, original.id);

    expect(copy!.checklist.map(({ text, done }) => [text, done])).toEqual([
      ["Encaixotar", false],
      ["Chamar o frete", false],
    ]);
    expect(copy!.checklist.map((item) => item.id)).not.toContain(items[0].id);
    expect(copy!.reminders).toEqual([]);
    expect((await getTask(OWNER, copy!.id))!.reminders).toEqual([]);
  });

  it("não altera a original", async () => {
    const { original } = await fullTask();
    await addChecklistItem(OWNER, original.id, "Encaixotar");
    const before = (await getTask(OWNER, original.id))!;

    await duplicateTask(OWNER, original.id);

    expect(await getTask(OWNER, original.id)).toEqual(before);
  });

  it("duplica uma concluída como tarefa aberta, sem a repetição", async () => {
    const original = await createTask(OWNER, {
      title: "Regar",
      dueDate: "2026-12-20",
      repeat: "weekly",
    });
    await completeTask(OWNER, original.id, "2026-12-20");

    const copy = await duplicateTask(OWNER, original.id);

    expect(copy).toMatchObject({
      completedAt: null,
      repeat: null,
      repeatUntil: null,
    });
  });

  it("põe a cópia no fim do grupo do vencimento", async () => {
    const first = await createTask(OWNER, {
      title: "A",
      dueDate: "2026-12-20",
    });
    await createTask(OWNER, { title: "B", dueDate: "2026-12-20" });

    const copy = await duplicateTask(OWNER, first.id);

    const [row] = await getDb()
      .select()
      .from(task)
      .where(eq(task.id, copy!.id));
    expect(row.position).toBe(2);
  });

  it("corta o título longo para a cópia caber no limite de título", async () => {
    const original = await createTask(OWNER, { title: "a".repeat(TITLE_MAX) });

    const copy = await duplicateTask(OWNER, original.id);

    expect(copy!.title).toHaveLength(TITLE_MAX);
    expect(copy!.title.endsWith(" (cópia)")).toBe(true);
  });

  it("devolve null para tarefa inexistente, de outro usuário ou excluída, sem criar nada", async () => {
    const mine = await createTask(OWNER, { title: "Minha" });
    const gone = await createTask(OWNER, { title: "Excluída" });
    await deleteTask(OWNER, gone.id);

    expect(await duplicateTask(OWNER, "nao-existe")).toBeNull();
    expect(await duplicateTask(OTHER, mine.id)).toBeNull();
    expect(await duplicateTask(OWNER, gone.id)).toBeNull();
    expect(
      (await listTasks(OWNER, { status: "open" })).map((t) => t.title),
    ).toEqual(["Minha"]);
  });
});
