import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { getDb } from "@/db";
import { apiToken, task, user } from "@/db/schema";
import { createApiToken, revokeApiToken } from "@/lib/api-tokens/service";
import { createList } from "@/lib/lists/service";
import { completeTask, createTask, deleteTask } from "@/lib/tasks/service";
import { resetAuthTables } from "@/test/db";

import { GET as listTasks } from "../../route";
import { POST } from "./route";

const OWNER = "user-owner";
const OTHER = "user-other";
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

function post(id: string, token?: string, query = "") {
  return POST(
    new Request(`http://localhost:3000/api/v1/tarefas/${id}/concluir${query}`, {
      method: "POST",
      headers: token ? { authorization: `Bearer ${token}` } : {},
    }),
    { params: Promise.resolve({ id }) },
  );
}

async function rawTask(id: string) {
  const [row] = await getDb().select().from(task).where(eq(task.id, id));
  return row;
}

async function ownerTasks() {
  return getDb().select().from(task).where(eq(task.userId, OWNER));
}

async function lastUsedAt(id: string) {
  const [row] = await getDb()
    .select({ lastUsedAt: apiToken.lastUsedAt })
    .from(apiToken)
    .where(eq(apiToken.id, id));
  return row.lastUsedAt;
}

describe("POST /api/v1/tarefas/{id}/concluir", () => {
  let token: string;

  beforeEach(async () => {
    await resetAuthTables();
    await getDb()
      .insert(user)
      .values([
        { id: OWNER, name: "Dono", email: "dono@exemplo.com" },
        { id: OTHER, name: "Outro", email: "outro@exemplo.com" },
      ]);
    ({ token } = await createApiToken(OWNER, {
      name: "Concluidor",
      scope: "read_complete",
    }));
  });

  // CA4.
  it("responde 401 sem Bearer, com token inválido ou revogado, sem mudar a tarefa", async () => {
    const open = await createTask(OWNER, { title: "Pão" });
    const revoked = await createApiToken(OWNER, {
      name: "Revogado",
      scope: "read_complete",
    });
    await revokeApiToken(OWNER, revoked.apiToken.id);
    const before = await rawTask(open.id);

    for (const bearer of [
      undefined,
      `kairo_${"a".repeat(43)}`,
      revoked.token,
    ]) {
      const response = await post(open.id, bearer);
      expect(response.status).toBe(401);
      expect(response.headers.get("WWW-Authenticate")).toBe("Bearer");
      expect((await response.json()).error).toBe("unauthorized");
    }
    expect(await rawTask(open.id)).toEqual(before);
  });

  // CA5.
  it("responde 403 forbidden para token read, mantém a tarefa aberta e grava o último uso", async () => {
    const reader = await createApiToken(OWNER, { name: "Leitor" });
    const open = await createTask(OWNER, { title: "Pão" });

    const response = await post(open.id, reader.token);

    expect(response.status).toBe(403);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({
      error: "forbidden",
      message: "Este token não tem permissão para concluir tarefas.",
    });
    expect((await rawTask(open.id)).completedAt).toBeNull();
    expect(await lastUsedAt(reader.apiToken.id)).toBeInstanceOf(Date);
  });

  // CA6.
  it("conclui uma tarefa simples e responde com os campos do GET /api/v1/tarefas", async () => {
    const list = await createList(OWNER, { name: "Casa" });
    const open = await createTask(OWNER, {
      title: "Pão",
      dueDate: "2026-11-20",
      dueTime: "08:00",
      listId: list.id,
      reminders: [15],
    });

    const response = await post(open.id, token);

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const body = await response.json();
    expect(Object.keys(body).sort()).toEqual(["data", "next", "syncedAt"]);
    expect(body.syncedAt).toMatch(ISO_UTC);
    expect(body.next).toBeNull();
    expect(body.data.id).toBe(open.id);
    expect(body.data.completedAt).toMatch(ISO_UTC);

    const listed = await (
      await listTasks(
        new Request("http://localhost:3000/api/v1/tarefas", {
          headers: { authorization: `Bearer ${token}` },
        }),
      )
    ).json();
    expect(Object.keys(body.data).sort()).toEqual(
      Object.keys(listed.data[0]).sort(),
    );
    expect(body.data).toEqual(listed.data[0]);
    expect((await rawTask(open.id)).completedAt).toBeInstanceOf(Date);
  });

  // CA7 pela rota (a data seguinte com "hoje" fixo fica no teste do serviço).
  it("conclui a recorrente e devolve a próxima em next", async () => {
    const weekly = await createTask(OWNER, {
      title: "Feira",
      dueDate: "2026-11-20",
      repeat: "weekly",
    });

    const body = await (await post(weekly.id, token)).json();

    expect(body.data).toMatchObject({ id: weekly.id, repeat: null });
    expect(body.data.completedAt).toMatch(ISO_UTC);
    expect(body.next).toMatchObject({
      title: "Feira",
      repeat: "weekly",
      completedAt: null,
      deletedAt: null,
    });
    expect(body.next.id).not.toBe(weekly.id);
    expect(body.next.dueDate > "2026-11-20").toBe(true);
  });

  // CA9.
  it("responde 200 para tarefa já concluída, sem mudar completedAt nem criar outra", async () => {
    const plain = await createTask(OWNER, { title: "Pão" });
    await completeTask(OWNER, plain.id);
    const weekly = await createTask(OWNER, {
      title: "Feira",
      dueDate: "2026-11-20",
      repeat: "weekly",
    });
    await completeTask(OWNER, weekly.id);
    const count = (await ownerTasks()).length;

    for (const id of [plain.id, weekly.id]) {
      const before = await rawTask(id);
      const response = await post(id, token);
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.next).toBeNull();
      expect(body.data.completedAt).toBe(before.completedAt!.toISOString());
    }
    const sameDue = await post(weekly.id, token, "?vencimento=2026-11-20");
    expect(sameDue.status).toBe(200);
    expect((await sameDue.json()).next).toBeNull();
    expect(await ownerTasks()).toHaveLength(count);
  });

  // CA10.
  it("responde 404 para tarefa inexistente, de outro usuário ou excluída", async () => {
    const theirs = await createTask(OTHER, { title: "Do outro" });
    const removed = await createTask(OWNER, { title: "Excluída" });
    await deleteTask(OWNER, removed.id);
    const before = await getDb().select().from(task);

    for (const id of ["nao-existe", theirs.id, removed.id]) {
      const response = await post(id, token);
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({
        error: "not_found",
        message: "Tarefa não encontrada.",
      });
    }
    expect(await getDb().select().from(task)).toEqual(before);
  });

  // CA11.
  it("responde 404 para o vencimento de uma ocorrência virtual e conclui com o da atual", async () => {
    const weekly = await createTask(OWNER, {
      title: "Feira",
      dueDate: "2026-11-20",
      repeat: "weekly",
    });
    const undated = await createTask(OWNER, { title: "Sem data" });
    const before = await getDb().select().from(task);

    expect(
      (await post(weekly.id, token, "?vencimento=2026-11-27")).status,
    ).toBe(404);
    expect(
      (await post(undated.id, token, "?vencimento=2026-11-20")).status,
    ).toBe(404);
    expect(await getDb().select().from(task)).toEqual(before);

    const response = await post(weekly.id, token, "?vencimento=2026-11-20");
    expect(response.status).toBe(200);
    expect((await response.json()).next).not.toBeNull();
  });

  // CA12.
  it.each(["2026-02-30", "2026-11-9", "20/11/2026", ""])(
    "responde 400 para vencimento %j sem mudar a tarefa",
    async (value) => {
      const open = await createTask(OWNER, {
        title: "Pão",
        dueDate: "2026-11-20",
      });
      const before = await rawTask(open.id);

      const response = await post(
        open.id,
        token,
        `?vencimento=${encodeURIComponent(value)}`,
      );

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        error: "invalid_request",
        message: "O parâmetro vencimento precisa ser uma data AAAA-MM-DD.",
      });
      expect(await rawTask(open.id)).toEqual(before);
    },
  );

  it("CA12: com token read, o 403 vem antes do 400", async () => {
    const reader = await createApiToken(OWNER, { name: "Leitor" });
    const open = await createTask(OWNER, { title: "Pão" });

    const response = await post(open.id, reader.token, "?vencimento=x");

    expect(response.status).toBe(403);
  });

  // CA13: leituras e escritas somam no mesmo limite do token.
  it("responde 429 com Retry-After depois de 60 requisições entre GET e POST", async () => {
    const open = await createTask(OWNER, { title: "Pão" });
    const read = () =>
      listTasks(
        new Request("http://localhost:3000/api/v1/tarefas", {
          headers: { authorization: `Bearer ${token}` },
        }),
      );
    for (let i = 0; i < 30; i++) {
      expect((await read()).status).toBe(200);
      expect((await post(open.id, token)).status).toBe(200);
    }

    const response = await post(open.id, token);

    expect(response.status).toBe(429);
    expect(Number(response.headers.get("Retry-After"))).toBeGreaterThanOrEqual(
      1,
    );
    expect((await response.json()).error).toBe("rate_limited");
  });
});
