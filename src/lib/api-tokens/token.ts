import { createHash, randomBytes } from "node:crypto";

// Formato e hash dos tokens de API (SPEC-69, ADR 0015). São contrato com a #70 e com o outro
// app: mudar qualquer um deles invalida os tokens já gerados.

export const TOKEN_PREFIX = "kairo_";
// "kairo_" + 5 caracteres: o trecho que a lista mostra para identificar o token.
export const PREFIX_LENGTH = 11;

// 32 bytes aleatórios em base64url (43 caracteres, sem "=").
export function generateApiToken(): string {
  return TOKEN_PREFIX + randomBytes(32).toString("base64url");
}

export function tokenPrefix(token: string): string {
  return token.slice(0, PREFIX_LENGTH);
}

// SHA-256 em hex, sem sal: o token já tem 256 bits aleatórios, e o hash determinístico deixa
// a #70 achar a linha pelo índice único.
export function hashApiToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
