import { beforeEach, describe, expect, it } from "vitest";

import { getDb } from "@/db";
import { user } from "@/db/schema";
import { createApiToken } from "@/lib/api-tokens/service";
import { createList } from "@/lib/lists/service";
import { completeTask, createTask } from "@/lib/tasks/service";
import { resetAuthTables } from "@/test/db";

import { GET } from "./route";

const OWNER = "user-owner";
const OTHER = "user-other";
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

function get(query = "", token?: string) {
  return GET(
    new Request(`http://localhost:3000/api/v1/tarefas${query}`, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    }),
  );
}

describe("GET /api/v1/tarefas", () => {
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

  // SPEC-70, CA4.
  it("devolve as tarefas do dono do token no envelope, com os 12 campos serializados", async () => {
    const list = await createList(OWNER, { name: "Casa" });
    const open = await createTask(OWNER, {
      title: "Pagar a luz",
      description: "Vence dia 10",
      dueDate: "2026-11-10",
      dueTime: "09:30",
      listId: list.id,
      repeat: "monthly",
      repeatUntil: "2027-06-30",
      reminders: [15],
    });
    const done = await createTask(OWNER, { title: "Feita" });
    await completeTask(OWNER, done.id);
    await createTask(OTHER, { title: "Do outro" });

    const response = await get("", token);

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const body = await response.json();
    expect(Object.keys(body).sort()).toEqual(["data", "syncedAt"]);
    expect(body.syncedAt).toMatch(ISO_UTC);
    expect(body.data).toHaveLength(2);

    const item = body.data.find((task: { id: string }) => task.id === open.id);
    expect(Object.keys(item).sort()).toEqual([
      "completedAt",
      "createdAt",
      "deletedAt",
      "description",
      "dueDate",
      "dueTime",
      "id",
      "listId",
      "repeat",
      "repeatUntil",
      "title",
      "updatedAt",
    ]);
    expect(item).toMatchObject({
      title: "Pagar a luz",
      description: "Vence dia 10",
      dueDate: "2026-11-10",
      dueTime: "09:30",
      listId: list.id,
      repeat: "monthly",
      repeatUntil: "2027-06-30",
      completedAt: null,
      deletedAt: null,
    });
    expect(item.createdAt).toMatch(ISO_UTC);
    expect(item.updatedAt).toMatch(ISO_UTC);

    const finished = body.data.find(
      (task: { id: string }) => task.id === done.id,
    );
    expect(finished.completedAt).toMatch(ISO_UTC);
    expect(finished.dueDate).toBeNull();
    expect(finished.dueTime).toBeNull();
  });

  // SPEC-70, CA5: o syncedAt de uma resposta serve de desde para a seguinte.
  it("com o syncedAt como desde, devolve só o que mudou depois", async () => {
    await createTask(OWNER, { title: "Antes" });
    const first = await (await get("", token)).json();

    await createTask(OWNER, { title: "Depois" });
    const response = await get(
      `?desde=${encodeURIComponent(first.syncedAt)}`,
      token,
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data.map((task: { title: string }) => task.title)).toEqual([
      "Depois",
    ]);
  });

  // SPEC-70, CA6.
  it.each([["2026-11-08T10:00:00"], ["2026-11-08"], [""], ["ontem"]])(
    "responde 400 com desde=%j",
    async (value) => {
      const response = await get(`?desde=${encodeURIComponent(value)}`, token);

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        error: "invalid_request",
        message: "O parâmetro desde precisa ser um instante ISO 8601 com fuso.",
      });
    },
  );

  // SPEC-70, CA1.
  it("responde 401 sem token", async () => {
    await createTask(OWNER, { title: "Secreta" });

    const response = await get();

    expect(response.status).toBe(401);
    expect(response.headers.get("WWW-Authenticate")).toBe("Bearer");
    expect(await response.json()).toEqual({
      error: "unauthorized",
      message: "Token de API ausente ou inválido.",
    });
  });
});
