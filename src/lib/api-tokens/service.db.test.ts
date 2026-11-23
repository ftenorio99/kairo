import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { getDb } from "@/db";
import { apiToken, user } from "@/db/schema";
import { resetAuthTables } from "@/test/db";

import {
  createApiToken,
  findActiveApiToken,
  listApiTokens,
  revokeApiToken,
  touchApiTokenLastUsed,
} from "./service";
import { hashApiToken } from "./token";

const OWNER = "user-owner";
const OTHER = "user-other";

async function rawToken(id: string) {
  const [row] = await getDb()
    .select()
    .from(apiToken)
    .where(eq(apiToken.id, id));
  return row;
}

// Recua a criação para fixar a ordem da lista sem depender do relógio.
async function backdate(id: string, seconds: number) {
  await getDb()
    .update(apiToken)
    .set({
      createdAt: sql`${apiToken.createdAt} - make_interval(secs => ${seconds})`,
    })
    .where(eq(apiToken.id, id));
}

describe("serviço de tokens de API", () => {
  beforeEach(async () => {
    await resetAuthTables();
    await getDb()
      .insert(user)
      .values([
        { id: OWNER, name: "Dono", email: "dono@exemplo.com" },
        { id: OTHER, name: "Outro", email: "outro@exemplo.com" },
      ]);
  });

  // CA2: só o hash e o prefixo vão para o banco.
  it("grava só o hash SHA-256 e o prefixo, nunca o token inteiro", async () => {
    const { token, apiToken: created } = await createApiToken(OWNER, {
      name: "App de leitura",
    });

    const row = await rawToken(created.id);
    expect(row.userId).toBe(OWNER);
    expect(row.name).toBe("App de leitura");
    expect(row.tokenHash).toBe(hashApiToken(token));
    expect(row.prefix).toBe(token.slice(0, 11));
    expect(row.lastUsedAt).toBeNull();
    expect(row.deletedAt).toBeNull();
    for (const value of Object.values(row)) expect(value).not.toBe(token);
    expect(JSON.stringify(row)).not.toContain(token);
  });

  // CA1: o token devolvido tem o formato da spec.
  it("devolve o token inteiro uma vez, junto do item da lista", async () => {
    const { token, apiToken: created } = await createApiToken(OWNER, {
      name: "App",
    });
    expect(token).toMatch(/^kairo_[A-Za-z0-9_-]{43}$/);
    expect(created).toEqual({
      id: expect.any(String),
      name: "App",
      prefix: token.slice(0, 11),
      scope: "read",
      createdAt: expect.any(Date),
      lastUsedAt: null,
    });
  });

  // SPEC-121, CA2: sem escopo cria "read"; com "read_complete" grava esse; a lista e o
  // findActiveApiToken devolvem o escopo.
  it("grava o escopo pedido, read por padrão, e o devolve na lista", async () => {
    const { apiToken: reader } = await createApiToken(OWNER, {
      name: "Leitor",
    });
    const { token, apiToken: writer } = await createApiToken(OWNER, {
      name: "Concluidor",
      scope: "read_complete",
    });

    expect(reader.scope).toBe("read");
    expect(writer.scope).toBe("read_complete");
    expect((await rawToken(writer.id)).scope).toBe("read_complete");
    const scopes = Object.fromEntries(
      (await listApiTokens(OWNER)).map((item) => [item.name, item.scope]),
    );
    expect(scopes).toEqual({ Leitor: "read", Concluidor: "read_complete" });
    expect((await findActiveApiToken(token))?.scope).toBe("read_complete");
  });

  // SPEC-121, CA1: a coluna tem default "read" (tokens anteriores à migração) e o check
  // recusa outros valores.
  it("usa read como default da coluna e recusa escopo fora dos dois", async () => {
    const [row] = await getDb()
      .insert(apiToken)
      .values({
        userId: OWNER,
        name: "Antigo",
        prefix: "kairo_old00",
        tokenHash: "hash-antigo",
      })
      .returning();
    expect(row.scope).toBe("read");

    await expect(
      getDb().execute(
        sql`insert into api_token (user_id, name, prefix, token_hash, scope)
            values (${OWNER}, 'Errado', 'kairo_bad00', 'hash-errado', 'write')`,
      ),
    ).rejects.toThrow();
  });

  // CA4: só os ativos do usuário, do mais novo para o mais antigo, sem o hash.
  it("lista só os tokens ativos do usuário, do mais novo para o mais antigo", async () => {
    const old = await createApiToken(OWNER, { name: "Antigo" });
    const revoked = await createApiToken(OWNER, { name: "Revogado" });
    const recent = await createApiToken(OWNER, { name: "Recente" });
    await createApiToken(OTHER, { name: "De outro" });
    await backdate(old.apiToken.id, 20);
    await backdate(revoked.apiToken.id, 10);
    await revokeApiToken(OWNER, revoked.apiToken.id);

    const tokens = await listApiTokens(OWNER);

    expect(tokens.map((item) => item.name)).toEqual(["Recente", "Antigo"]);
    expect(tokens[0]).toEqual(recent.apiToken);
    for (const item of tokens) {
      expect(Object.keys(item).sort()).toEqual([
        "createdAt",
        "id",
        "lastUsedAt",
        "name",
        "prefix",
        "scope",
      ]);
    }
  });

  // CA6: a revogação é lógica e tira o token da lista.
  it("revoga preenchendo deleted_at e tira o token da lista", async () => {
    const { apiToken: created } = await createApiToken(OWNER, { name: "App" });

    expect(await revokeApiToken(OWNER, created.id)).toBe(true);

    const row = await rawToken(created.id);
    expect(row.deletedAt).toBeInstanceOf(Date);
    expect(row.updatedAt.getTime()).toBeGreaterThanOrEqual(
      row.createdAt.getTime(),
    );
    expect(await listApiTokens(OWNER)).toEqual([]);
  });

  // CA7: revogar de novo, inexistente ou de outro usuário não altera nada.
  it("não revoga token já revogado, inexistente ou de outro usuário", async () => {
    const { apiToken: mine } = await createApiToken(OWNER, { name: "Meu" });
    const { apiToken: theirs } = await createApiToken(OTHER, { name: "Dele" });
    await revokeApiToken(OWNER, mine.id);
    const revokedAt = (await rawToken(mine.id)).deletedAt;

    expect(await revokeApiToken(OWNER, mine.id)).toBe(false);
    expect(await revokeApiToken(OWNER, "nao-existe")).toBe(false);
    expect(await revokeApiToken(OWNER, theirs.id)).toBe(false);

    expect((await rawToken(mine.id)).deletedAt).toEqual(revokedAt);
    expect((await rawToken(theirs.id)).deletedAt).toBeNull();
  });

  // SPEC-70: a API acha o token pelo hash, entre os não revogados.
  describe("findActiveApiToken", () => {
    it("acha o token ativo pelo valor inteiro", async () => {
      const { token, apiToken: created } = await createApiToken(OWNER, {
        name: "App",
      });

      expect(await findActiveApiToken(token)).toEqual({
        id: created.id,
        userId: OWNER,
        scope: "read",
        lastUsedAt: null,
      });
    });

    it("devolve null para token revogado, inexistente ou com formato errado", async () => {
      const { token, apiToken: created } = await createApiToken(OWNER, {
        name: "App",
      });
      await revokeApiToken(OWNER, created.id);

      expect(await findActiveApiToken(token)).toBeNull();
      expect(await findActiveApiToken(`kairo_${"a".repeat(43)}`)).toBeNull();
      expect(await findActiveApiToken("kairo_curto")).toBeNull();
      expect(await findActiveApiToken("")).toBeNull();
    });
  });

  // SPEC-70, CA9: último uso no máximo uma vez por minuto, sem mexer no updated_at.
  describe("touchApiTokenLastUsed", () => {
    async function setLastUsedSecondsAgo(id: string, seconds: number) {
      await getDb()
        .update(apiToken)
        .set({ lastUsedAt: sql`now() - make_interval(secs => ${seconds})` })
        .where(eq(apiToken.id, id));
      return (await rawToken(id)).lastUsedAt;
    }

    it("grava o último uso quando ele é nulo, sem mudar updated_at", async () => {
      const { apiToken: created } = await createApiToken(OWNER, {
        name: "App",
      });
      const before = await rawToken(created.id);

      await touchApiTokenLastUsed(created.id);

      const after = await rawToken(created.id);
      expect(after.lastUsedAt).toBeInstanceOf(Date);
      expect(after.updatedAt).toEqual(before.updatedAt);
    });

    it("não grava de novo dentro de 60 segundos", async () => {
      const { apiToken: created } = await createApiToken(OWNER, {
        name: "App",
      });
      const recent = await setLastUsedSecondsAgo(created.id, 30);

      await touchApiTokenLastUsed(created.id);

      expect((await rawToken(created.id)).lastUsedAt).toEqual(recent);
    });

    it("grava de novo quando o último uso tem mais de 60 segundos", async () => {
      const { apiToken: created } = await createApiToken(OWNER, {
        name: "App",
      });
      const old = await setLastUsedSecondsAgo(created.id, 61);

      await touchApiTokenLastUsed(created.id);

      const lastUsedAt = (await rawToken(created.id)).lastUsedAt;
      expect(lastUsedAt!.getTime()).toBeGreaterThan(old!.getTime());
    });

    it("não grava em token revogado", async () => {
      const { apiToken: created } = await createApiToken(OWNER, {
        name: "App",
      });
      await revokeApiToken(OWNER, created.id);

      await touchApiTokenLastUsed(created.id);

      expect((await rawToken(created.id)).lastUsedAt).toBeNull();
    });
  });
});
