import { beforeEach, describe, expect, it } from "vitest";

import { getDb } from "@/db";
import { user } from "@/db/schema";
import { createApiToken, revokeApiToken } from "@/lib/api-tokens/service";
import { createList, deleteList } from "@/lib/lists/service";
import {
  completeTask,
  createTask,
  deleteTask,
  updateTask,
} from "@/lib/tasks/service";
import { resetAuthTables } from "@/test/db";

import { GET } from "./route";

const OWNER = "user-owner";
const OTHER = "user-other";
const HEADER = "titulo,descricao,lista,vencimento,concluida\r\n";

// Response.text() descarta o BOM inicial; lê os bytes para conferi-lo.
async function readCsv(response: Response) {
  return new TextDecoder("utf-8", { ignoreBOM: true }).decode(
    await response.arrayBuffer(),
  );
}

function get(query = "", token?: string) {
  return GET(
    new Request(`http://localhost:3000/api/v1/tarefas/exportar${query}`, {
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

  // CA1.
  it("responde 200 com os cabeçalhos do arquivo CSV", async () => {
    const response = await get("", token);

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(
      "text/csv; charset=utf-8",
    );
    expect(response.headers.get("Content-Disposition")).toBe(
      'attachment; filename="tarefas.csv"',
    );
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  // CA5.
  it("sem tarefas, devolve só o BOM e o cabeçalho", async () => {
    expect(await readCsv(await get("", token))).toBe("﻿" + HEADER);
  });

  // CA2, CA3 e CA4.
  it("exporta as tarefas ativas do dono, na ordem da API, com os valores formatados", async () => {
    const list = await createList(OWNER, { name: "Casa" });
    const pay = await createTask(OWNER, {
      title: "Pagar a luz",
      description: "Vence dia 10",
      dueDate: "2026-11-10",
      dueTime: "09:30",
      listId: list.id,
    });
    const done = await createTask(OWNER, { title: "Feita" });
    await completeTask(OWNER, done.id);
    const removed = await createTask(OWNER, { title: "Excluída" });
    await deleteTask(OWNER, removed.id);
    await createTask(OTHER, { title: "Do outro" });
    await createTask(OWNER, {
      title: "Série",
      dueDate: "2026-11-12",
      repeat: "daily",
    });
    // Mexer na primeira tarefa a leva para o fim: a ordem é updated_at, não created_at.
    await updateTask(OWNER, pay.id, { description: "Vence dia 10" });

    const text = await readCsv(await get("", token));

    expect(text).toBe(
      "﻿" +
        HEADER +
        "Feita,,,,sim\r\n" +
        "Série,,,2026-11-12,não\r\n" +
        "Pagar a luz,Vence dia 10,Casa,2026-11-10,não\r\n",
    );
  });

  // CA4: a lista excluída solta a tarefa.
  it("deixa a lista vazia quando a lista foi excluída", async () => {
    const list = await createList(OWNER, { name: "Casa" });
    await createTask(OWNER, { title: "A", listId: list.id });
    await deleteList(OWNER, list.id);

    expect(await readCsv(await get("", token))).toBe(
      "﻿" + HEADER + "A,,,,não\r\n",
    );
  });

  // CA8.
  it("ignora desde, inicio e fim, mesmo inválidos", async () => {
    await createTask(OWNER, { title: "A" });

    const response = await get("?desde=lixo&inicio=x&fim=y", token);

    expect(response.status).toBe(200);
    expect(await readCsv(response)).toBe("﻿" + HEADER + "A,,,,não\r\n");
  });

  // CA9.
  it("responde 401 sem token e com token inválido", async () => {
    for (const bad of [undefined, "kairo_invalido"]) {
      const response = await get("", bad);
      expect(response.status).toBe(401);
      expect(response.headers.get("WWW-Authenticate")).toBe("Bearer");
      expect((await response.json()).error).toBe("unauthorized");
    }
  });

  it("responde 401 com token revogado", async () => {
    const { token: revoked, apiToken } = await createApiToken(OWNER, {
      name: "Velho",
    });
    await revokeApiToken(OWNER, apiToken.id);

    const response = await get("", revoked);

    expect(response.status).toBe(401);
    expect(response.headers.get("WWW-Authenticate")).toBe("Bearer");
    expect((await response.json()).error).toBe("unauthorized");
  });

  // CA10.
  it("aceita token read_complete", async () => {
    const { token: completer } = await createApiToken(OWNER, {
      name: "Concluidor",
      scope: "read_complete",
    });

    await createTask(OWNER, { title: "A" });

    const withRead = await get("", token);
    const withComplete = await get("", completer);

    expect(withComplete.status).toBe(200);
    expect(await readCsv(withComplete)).toBe(await readCsv(withRead));
  });

  // CA11.
  it("responde 429 com Retry-After na 61ª requisição", async () => {
    for (let i = 0; i < 60; i++) await get("", token);

    const response = await get("", token);

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).not.toBeNull();
    expect((await response.json()).error).toBe("rate_limited");
  });
});
