// Token de API como as telas recebem: sem o hash (SPEC-69, CA4).
export type ApiToken = {
  id: string;
  name: string;
  prefix: string;
  createdAt: Date;
  lastUsedAt: Date | null;
};

// Resultado da criação: o token inteiro só existe aqui, uma vez.
export type CreatedApiToken = {
  token: string;
  apiToken: ApiToken;
};
