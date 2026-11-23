import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { getDb } from "@/db";
import { apiToken, user } from "@/db/schema";
import { createApiToken, revokeApiToken } from "@/lib/api-tokens/service";
import { resetAuthTables } from "@/test/db";

import { authenticateApiRequest } from "./auth";

const OWNER = "user-owner";

function request(headers: Record<string, string> = {}) {
  return new Request("http://localhost:3000/api/v1/tarefas", { headers });
}

async function lastUsedAt(id: string) {
  const [row] = await getDb()
    .select({ lastUsedAt: apiToken.lastUsedAt })
    .from(apiToken)
    .where(eq(apiToken.id, id));
  return row.lastUsedAt;
}

async function expectUnauthorized(headers: Record<string, string>) {
  const result = await authenticateApiRequest(request(headers));
  expect(result.ok).toBe(false);
  if (result.ok) return;
  expect(result.response.status).toBe(401);
  expect(result.response.headers.get("WWW-Authenticate")).toBe("Bearer");
  expect(await result.response.json()).toEqual({
    error: "unauthorized",
    message: "Token de API ausente ou inválido.",
  });
}

describe("authenticateApiRequest", () => {
  beforeEach(async () => {
    await resetAuthTables();
    await getDb()
      .insert(user)
      .values({ id: OWNER, name: "Dono", email: "dono@exemplo.com" });
  });

  // SPEC-70, CA1.
  it("responde 401 sem cabeçalho, com outro esquema ou com Bearer vazio", async () => {
    await expectUnauthorized({});
    await expectUnauthorized({ authorization: "Basic dXNlcjpzZW5oYQ==" });
    await expectUnauthorized({ authorization: "Bearer" });
    await expectUnauthorized({ authorization: "Bearer " });
  });

  it("responde 401 com token inexistente, revogado ou só com o cookie de sessão", async () => {
    const { token, apiToken: created } = await createApiToken(OWNER, {
      name: "App",
    });
    await revokeApiToken(OWNER, created.id);

    await expectUnauthorized({
      authorization: `Bearer kairo_${"a".repeat(43)}`,
    });
    await expectUnauthorized({ authorization: `Bearer ${token}` });
    await expectUnauthorized({
      cookie: "better-auth.session_token=qualquer-coisa",
    });
    expect(await lastUsedAt(created.id)).toBeNull();
  });

  // SPEC-70, CA1 e CA9.
  it("aceita um token válido, sem diferença de maiúsculas no esquema, e grava o último uso", async () => {
    const { token, apiToken: created } = await createApiToken(OWNER, {
      name: "App",
    });

    expect(
      await authenticateApiRequest(
        request({ authorization: `bearer ${token}` }),
      ),
    ).toEqual({ ok: true, userId: OWNER, scope: "read" });
    expect(await lastUsedAt(created.id)).toBeInstanceOf(Date);
  });

  // SPEC-121: o resultado traz o escopo do token.
  it("devolve o escopo read_complete do token", async () => {
    const { token } = await createApiToken(OWNER, {
      name: "Concluidor",
      scope: "read_complete",
    });

    expect(
      await authenticateApiRequest(
        request({ authorization: `Bearer ${token}` }),
      ),
    ).toEqual({ ok: true, userId: OWNER, scope: "read_complete" });
  });

  it("não grava o último uso de novo na segunda requisição do mesmo minuto", async () => {
    const { token, apiToken: created } = await createApiToken(OWNER, {
      name: "App",
    });
    await authenticateApiRequest(request({ authorization: `Bearer ${token}` }));
    const first = await lastUsedAt(created.id);

    await authenticateApiRequest(request({ authorization: `Bearer ${token}` }));

    expect(await lastUsedAt(created.id)).toEqual(first);
  });

  // SPEC-70, CA8, com a instância única do limitador.
  it("responde 429 com Retry-After na 61ª requisição do token", async () => {
    const { token } = await createApiToken(OWNER, { name: "App" });
    const headers = { authorization: `Bearer ${token}` };
    for (let i = 0; i < 60; i++) {
      expect((await authenticateApiRequest(request(headers))).ok).toBe(true);
    }

    const result = await authenticateApiRequest(request(headers));

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.response.status).toBe(429);
    const retryAfter = Number(result.response.headers.get("Retry-After"));
    expect(retryAfter).toBeGreaterThanOrEqual(1);
    expect(retryAfter).toBeLessThanOrEqual(60);
    expect(await result.response.json()).toEqual({
      error: "rate_limited",
      message: "Limite de 60 requisições por minuto atingido.",
    });
  });
});
