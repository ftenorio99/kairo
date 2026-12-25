// Configuração da API da Claude (F14, SPEC-74, ADR 0025), lida em tempo de execução, como as
// chaves VAPID: a imagem é gerada fora do servidor (ADR 0007). Sem a chave, a interpretação
// fica desligada e a captura rápida salva só a tarefa (F13). O nome não é ANTHROPIC_API_KEY
// de propósito: o Claude Code lê essa variável e passaria a cobrar o uso dele na chave.

export const DEFAULT_BASE_URL = "https://api.anthropic.com";

export type ClaudeConfig = {
  apiKey: string;
  baseUrl: string;
};

export function getClaudeConfig(): ClaudeConfig | null {
  const apiKey = process.env.CLAUDE_API_KEY?.trim();
  if (!apiKey) return null;
  const baseUrl = (
    process.env.CLAUDE_BASE_URL?.trim() || DEFAULT_BASE_URL
  ).replace(/\/+$/, "");
  return { apiKey, baseUrl };
}
