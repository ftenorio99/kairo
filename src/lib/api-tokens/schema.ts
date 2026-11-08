import { z } from "zod";

export const API_TOKEN_NAME_MAX = 50;
export const NAME_REQUIRED = "Informe um nome";
export const NAME_TOO_LONG = `Use até ${API_TOKEN_NAME_MAX} caracteres`;
export const API_TOKEN_NOT_FOUND = "Token não encontrado.";

export const createApiTokenInput = z.object({
  name: z
    .string({ error: NAME_REQUIRED })
    .trim()
    .min(1, { error: NAME_REQUIRED })
    .max(API_TOKEN_NAME_MAX, { error: NAME_TOO_LONG }),
});

export const apiTokenId = z
  .string({ error: API_TOKEN_NOT_FOUND })
  .min(1, { error: API_TOKEN_NOT_FOUND });

export type CreateApiTokenInput = z.output<typeof createApiTokenInput>;
