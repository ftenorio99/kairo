import { z } from "zod";

export const API_TOKEN_NAME_MAX = 50;
export const NAME_REQUIRED = "Informe um nome";
export const NAME_TOO_LONG = `Use até ${API_TOKEN_NAME_MAX} caracteres`;
export const API_TOKEN_NOT_FOUND = "Token não encontrado.";
export const SCOPE_INVALID = "Escolha um escopo válido";

// Escopos do token (SPEC-121, ADR 0020). Sem escolha, o token só lê.
export const API_TOKEN_SCOPES = ["read", "read_complete"] as const;

export const createApiTokenInput = z.object({
  name: z
    .string({ error: NAME_REQUIRED })
    .trim()
    .min(1, { error: NAME_REQUIRED })
    .max(API_TOKEN_NAME_MAX, { error: NAME_TOO_LONG }),
  scope: z.enum(API_TOKEN_SCOPES, { error: SCOPE_INVALID }).default("read"),
});

export const apiTokenId = z
  .string({ error: API_TOKEN_NOT_FOUND })
  .min(1, { error: API_TOKEN_NOT_FOUND });

export type CreateApiTokenInput = z.output<typeof createApiTokenInput>;
