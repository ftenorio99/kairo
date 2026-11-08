import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { getDb } from "@/db";
import { apiToken, user } from "@/db/schema";
import { resetAuthTables } from "@/test/db";

import { createApiToken, listApiTokens, revokeApiToken } from "./service";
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
      createdAt: expect.any(Date),
      lastUsedAt: null,
    });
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
});
