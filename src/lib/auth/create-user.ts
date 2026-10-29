import { randomUUID } from "node:crypto";

import { hashPassword } from "better-auth/crypto";
import { and, eq } from "drizzle-orm";

import { getDb } from "@/db";
import { account, session, user } from "@/db/schema";

import { MIN_PASSWORD_LENGTH } from "./index";

type CreateOrResetUserInput = {
  email: string;
  name?: string;
  password: string;
};

// Cria o usuário único ou, com o mesmo e-mail, redefine a senha e encerra as
// sessões abertas. Grava direto no banco porque `disableSignUp` bloqueia o
// cadastro pelo Better Auth; a conta segue o formato que ele usa no sign-up
// (provider "credential", accountId igual ao id do usuário).
export async function createOrResetUser({
  email,
  name,
  password,
}: CreateOrResetUserInput): Promise<{ created: boolean }> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail.includes("@")) {
    throw new Error("E-mail inválido.");
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(
      `A senha precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`,
    );
  }

  const hash = await hashPassword(password);

  return getDb().transaction(async (tx) => {
    const [existing] = await tx.select().from(user).limit(1);

    if (existing && existing.email !== normalizedEmail) {
      throw new Error(
        `Já existe um usuário (${existing.email}): o kairo tem um único usuário.`,
      );
    }

    if (existing) {
      await tx
        .update(account)
        .set({ password: hash })
        .where(
          and(
            eq(account.userId, existing.id),
            eq(account.providerId, "credential"),
          ),
        );
      await tx.delete(session).where(eq(session.userId, existing.id));
      return { created: false };
    }

    const userId = randomUUID();
    await tx.insert(user).values({
      id: userId,
      name: name?.trim() || normalizedEmail.split("@")[0],
      email: normalizedEmail,
    });
    await tx.insert(account).values({
      id: randomUUID(),
      accountId: userId,
      providerId: "credential",
      userId,
      password: hash,
    });
    return { created: true };
  });
}
