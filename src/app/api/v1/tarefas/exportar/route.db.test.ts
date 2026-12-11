import { beforeEach, describe, expect, it } from "vitest";

import { getDb } from "@/db";
import { user } from "@/db/schema";
import { createApiToken } from "@/lib/api-tokens/service";
import { createList, deleteList } from "@/lib/lists/service";
import { completeTask, createTask, deleteTask } from "@/lib/tasks/service";
import { resetAuthTables } from "@/test/db";

import { GET } from "./route";

const OWNER = "user-owner";
const OTHER = "user-other";
const BOM = "﻿";

function get(token?: string) {
  return GET(
    new Request("http://localhost:3000/api/v1/tarefas/exportar", {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    }),
  );
}

describe("GET /api/v1/tarefas/exportar", () => {
  let token: string;

  beforeEach(async () => {
    await resetAuthTables();
    await getDb()
      .insert(user)
      .values([
        { id: OWNER, name: "Dono", email: "dono@exemplo.com" },
        { id: OTHER, name: "Outro", email: "outro@exemplo.com" },
      ]);
    ({ token } = await createApiToken(OWNER, { name: "App" }));
  });

  it("responde 401 sem token e com token inválido", async () => {
    expect((await get()).status).toBe(401);
    expect((await get("token-invalido")).status).toBe(401);
  });

  it("devolve o arquivo tarefas.csv em text/csv UTF-8, como anexo", async () => {
    const response = await get(token);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(
      "text/csv; charset=utf-8",
    );
    expect(response.headers.get("content-disposition")).toBe(
      'attachment; filename="tarefas.csv"',
    );
    expect(await response.text()).toBe(
      `${BOM}título,descrição,lista,vencimento,concluída\r\n`,
    );
  });

  it("exporta uma linha por tarefa do dono, sem as excluídas nem as de outro usuário", async () => {
    const list = await createList(OWNER, { name: "Casa" });
    await createTask(OWNER, {
      title: "Pagar a luz",
      description: "Vence dia 10",
      dueDate: "2026-11-10",
      listId: list.id,
    });
    const done = await createTask(OWNER, { title: "Pão" });
    await completeTask(OWNER, done.id);
    const removed = await createTask(OWNER, { title: "Excluída" });
    await deleteTask(OWNER, removed.id);
    await createTask(OTHER, { title: "De outro" });

    const text = await (await get(token)).text();

    expect(text.split("\r\n")).toEqual([
      `${BOM}título,descrição,lista,vencimento,concluída`,
      "Pagar a luz,Vence dia 10,Casa,2026-11-10,não",
      "Pão,,,,sim",
      "",
    ]);
  });

  it("deixa a lista vazia quando ela foi excluída", async () => {
    const list = await createList(OWNER, { name: "Velha" });
    await createTask(OWNER, { title: "Solta", listId: list.id });
    await deleteList(OWNER, list.id);

    const text = await (await get(token)).text();

    expect(text.split("\r\n")[1]).toBe("Solta,,,,não");
  });

  it("escapa campos especiais e neutraliza fórmulas", async () => {
    await createTask(OWNER, {
      title: "=HYPERLINK(1)",
      description: 'Com, vírgula e "aspas"\ne quebra',
    });

    const text = await (await get(token)).text();

    expect(text).toContain(
      '\'=HYPERLINK(1),"Com, vírgula e ""aspas""\ne quebra",,,não\r\n',
    );
  });

  it("aceita token read_complete", async () => {
    const { token: completer } = await createApiToken(OWNER, {
      name: "Concluidor",
      scope: "read_complete",
    });
    expect((await get(completer)).status).toBe(200);
  });
});
