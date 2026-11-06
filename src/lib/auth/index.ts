import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";

import { getDb } from "@/db";
import * as schema from "@/db/schema";

import { authLogger } from "./logger";

export const MIN_PASSWORD_LENGTH = 12;

// Atrás de um proxy reverso que sobrescreve o cabeçalho (ex.: `X-Real-IP` no
// Nginx Proxy Manager), o rate limit passa a contar por cliente real. Sem a
// variável, fica o padrão do Better Auth (ADR 0007).
export function advancedOptions(ipHeader: string | undefined) {
  const header = ipHeader?.trim();
  if (!header) return undefined;
  return { ipAddress: { ipAddressHeaders: [header] } };
}

function createAuth(secret: string) {
  return betterAuth({
    secret,
    baseURL: process.env.BETTER_AUTH_URL,
    database: drizzleAdapter(getDb(), { provider: "pg", schema }),
    // Usuário único: sem cadastro público e sem "esqueci a senha"
    // (a conta nasce e é redefinida pelo `make user-create`).
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
    },
    // Ligado também em desenvolvimento; só vale para requisições HTTP,
    // não para chamadas `auth.api.*` feitas no servidor.
    rateLimit: {
      enabled: true,
      storage: "memory",
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
      },
    },
    advanced: advancedOptions(process.env.AUTH_IP_HEADER),
    // Erros em JSON e sem os valores das queries (#60, ADR 0008).
    logger: authLogger,
    telemetry: { enabled: false },
    plugins: [nextCookies()],
  });
}

export type Auth = ReturnType<typeof createAuth>;

// Em desenvolvimento o hot reload reavalia o módulo; guardar a instância em
// globalThis mantém o estado do rate limit e evita recriar a configuração.
const globalForAuth = globalThis as unknown as { kairoAuth?: Auth };

let auth: Auth | undefined;

// Criada só na primeira chamada, como o getDb(): o `next build` funciona sem
// BETTER_AUTH_SECRET e DATABASE_URL.
export function getAuth(): Auth {
  if (auth) return auth;
  if (globalForAuth.kairoAuth) {
    auth = globalForAuth.kairoAuth;
    return auth;
  }

  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) {
    throw new Error(
      "BETTER_AUTH_SECRET não definida: copie .env.example para .env",
    );
  }

  auth = createAuth(secret);
  if (process.env.NODE_ENV !== "production") globalForAuth.kairoAuth = auth;
  return auth;
}
