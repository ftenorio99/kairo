// Escopo do token (SPEC-121, ADR 0020): "read" só lê; "read_complete" também conclui tarefas.
export type ApiTokenScope = "read" | "read_complete";

// Token de API como as telas recebem: sem o hash (SPEC-69, CA4).
export type ApiToken = {
  id: string;
  name: string;
  prefix: string;
  scope: ApiTokenScope;
  createdAt: Date;
  lastUsedAt: Date | null;
};

// Resultado da criação: o token inteiro só existe aqui, uma vez.
export type CreatedApiToken = {
  token: string;
  apiToken: ApiToken;
};
