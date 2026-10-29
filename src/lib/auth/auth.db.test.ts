import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { getDb } from "@/db";
import { session, user } from "@/db/schema";
import { getAuth } from "@/lib/auth";
import { createOrResetUser } from "@/lib/auth/create-user";
import { resetAuthTables } from "@/test/db";

const BASE_URL = "http://localhost:3000";
const EMAIL = "eu@exemplo.com";
const PASSWORD = "senha-bem-longa-1";

let ipCounter = 0;

// Cada teste usa um IP próprio, para o rate limit de um não afetar o outro.
function nextIp() {
  ipCounter += 1;
  return `203.0.113.${ipCounter}`;
}

function post(path: string, body: unknown, ip: string, cookie?: string) {
  return getAuth().handler(
    new Request(`${BASE_URL}/api/auth${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: BASE_URL,
        "x-forwarded-for": ip,
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    }),
  );
}

function signIn(password: string, ip: string, email = EMAIL) {
  return post("/sign-in/email", { email, password }, ip);
}

function sessionCookie(response: Response) {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}

function sessionFor(cookie: string) {
  return getAuth().api.getSession({ headers: new Headers({ cookie }) });
}

describe("autenticação (Better Auth)", () => {
  beforeEach(async () => {
    await resetAuthTables();
    await createOrResetUser({ email: EMAIL, password: PASSWORD });
  });

  it("entra com e-mail e senha corretos e reconhece a sessão", async () => {
    const response = await signIn(PASSWORD, nextIp());

    expect(response.status).toBe(200);
    const cookie = sessionCookie(response);
    expect(cookie).toContain("session_token");
    const current = await sessionFor(cookie);
    expect(current?.user.email).toBe(EMAIL);
  });

  it("recusa senha errada e e-mail inexistente com 401 e sem cookie", async () => {
    const wrongPassword = await signIn("senha-errada-123", nextIp());
    const unknownEmail = await signIn(
      PASSWORD,
      nextIp(),
      "ninguem@exemplo.com",
    );

    for (const response of [wrongPassword, unknownEmail]) {
      expect(response.status).toBe(401);
      expect(response.headers.getSetCookie()).toHaveLength(0);
    }
  });

  it("bloqueia a 6ª tentativa de login do mesmo IP em 60 s", async () => {
    const ip = nextIp();
    const statuses = [];
    for (let attempt = 0; attempt < 6; attempt++) {
      statuses.push((await signIn("senha-errada-123", ip)).status);
    }

    expect(statuses.slice(0, 5)).toEqual([401, 401, 401, 401, 401]);
    expect(statuses[5]).toBe(429);
  });

  it("não aceita cadastro público", async () => {
    const response = await post(
      "/sign-up/email",
      { email: "novo@exemplo.com", password: PASSWORD, name: "Novo" },
      nextIp(),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      code: "EMAIL_PASSWORD_SIGN_UP_DISABLED",
    });
    expect(await getDb().select().from(user)).toHaveLength(1);
  });

  it("trata a sessão vencida como ausente", async () => {
    const cookie = sessionCookie(await signIn(PASSWORD, nextIp()));
    await getDb()
      .update(session)
      .set({ expiresAt: sql`now() - interval '1 minute'` });

    expect(await sessionFor(cookie)).toBeNull();
  });

  it("usa sessão de 30 dias, renovada no máximo uma vez por dia", () => {
    const { session: options } = getAuth().options;

    expect(options?.expiresIn).toBe(60 * 60 * 24 * 30);
    expect(options?.updateAge).toBe(60 * 60 * 24);
  });

  it("sair apaga a sessão e invalida o cookie antigo", async () => {
    const ip = nextIp();
    const cookie = sessionCookie(await signIn(PASSWORD, ip));
    const [{ userId }] = await getDb().select().from(session);

    const response = await post("/sign-out", {}, ip, cookie);

    expect(response.status).toBe(200);
    expect(
      await getDb().select().from(session).where(eq(session.userId, userId)),
    ).toHaveLength(0);
    expect(await sessionFor(cookie)).toBeNull();
  });
});
