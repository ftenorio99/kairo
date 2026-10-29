import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { getDb } from "@/db";
import { account, session, user } from "@/db/schema";
import { resetAuthTables } from "@/test/db";

import { createOrResetUser } from "./create-user";

const PASSWORD = "senha-bem-longa-1";

describe("createOrResetUser", () => {
  beforeEach(async () => {
    await resetAuthTables();
  });

  it("cria o usuário com a conta de senha do Better Auth", async () => {
    const result = await createOrResetUser({
      email: "Eu@Exemplo.com",
      password: PASSWORD,
    });

    expect(result).toEqual({ created: true });
    const [created] = await getDb().select().from(user);
    expect(created).toMatchObject({ email: "eu@exemplo.com", name: "eu" });
    const [credential] = await getDb().select().from(account);
    expect(credential).toMatchObject({
      providerId: "credential",
      accountId: created.id,
      userId: created.id,
    });
    expect(credential.password).not.toContain(PASSWORD);
  });

  it("com o mesmo e-mail, redefine a senha e encerra as sessões", async () => {
    await createOrResetUser({ email: "eu@exemplo.com", password: PASSWORD });
    const [existing] = await getDb().select().from(user);
    const [before] = await getDb().select().from(account);
    await getDb()
      .insert(session)
      .values({
        id: "s1",
        token: "t1",
        userId: existing.id,
        expiresAt: new Date(Date.now() + 60_000),
        updatedAt: new Date(),
      });

    const result = await createOrResetUser({
      email: "eu@exemplo.com",
      password: "outra-senha-bem-longa",
    });

    expect(result).toEqual({ created: false });
    const [after] = await getDb().select().from(account);
    expect(after.password).not.toBe(before.password);
    expect(
      await getDb()
        .select()
        .from(session)
        .where(eq(session.userId, existing.id)),
    ).toHaveLength(0);
  });

  it("recusa um segundo usuário com outro e-mail", async () => {
    await createOrResetUser({ email: "eu@exemplo.com", password: PASSWORD });

    await expect(
      createOrResetUser({ email: "outro@exemplo.com", password: PASSWORD }),
    ).rejects.toThrow(
      "Já existe um usuário (eu@exemplo.com): o kairo tem um único usuário.",
    );
    expect(await getDb().select().from(user)).toHaveLength(1);
  });

  it("recusa senha com menos de 12 caracteres", async () => {
    await expect(
      createOrResetUser({ email: "eu@exemplo.com", password: "curta" }),
    ).rejects.toThrow("A senha precisa ter pelo menos 12 caracteres.");
  });
});
