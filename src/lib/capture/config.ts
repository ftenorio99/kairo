// Configuração do OpenRouter (F14, SPEC-74, ADR 0017), lida em tempo de execução, como as
// chaves VAPID: a imagem é gerada fora do servidor (ADR 0007). Sem a chave, a interpretação
// fica desligada e a captura rápida salva só a tarefa (F13).

export const DEFAULT_MODEL = "deepseek/deepseek-v4.1-flash-1017";
export const DEFAULT_BASE_URL = "https://openrouter.ai/api/v1";

export type OpenRouterConfig = {
  apiKey: string;
  model: string;
  baseUrl: string;
};

export function getOpenRouterConfig(): OpenRouterConfig | null {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) return null;
  const model = process.env.OPENROUTER_MODEL?.trim() || DEFAULT_MODEL;
  const baseUrl = (
    process.env.OPENROUTER_BASE_URL?.trim() || DEFAULT_BASE_URL
  ).replace(/\/+$/, "");
  return { apiKey, model, baseUrl };
}
