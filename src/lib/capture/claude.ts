import Anthropic from "@anthropic-ai/sdk";

import { todayInSaoPaulo } from "@/lib/tasks/format";

import type { ClaudeConfig } from "./config";

// Cliente da API da Claude para a captura rápida (F14, SPEC-74, ADR 0025). Só a frase e a data
// de hoje em America/Sao_Paulo vão no pedido: nada da conta do usuário.

export const CAPTURE_TIMEOUT_MS = 8000;

// Modelo e preço mudam juntos: o custo sai da contagem de tokens vezes estes valores, em
// dólares por token, para prompts de até 100 mil tokens. O pedido não usa cache.
// https://platform.claude.com/docs/en/about-claude/pricing
export const MODEL = "claude-haiku-5-5";
export const INPUT_USD_PER_TOKEN = 0.1 / 1_000_000;
export const OUTPUT_USD_PER_TOKEN = 0.5 / 1_000_000;

// Folga para o raciocínio do modelo, que conta como saída, além do JSON curto.
const MAX_TOKENS = 2048;

export const SYSTEM_PROMPT = `Você interpreta frases curtas, em português, digitadas na captura rápida de uma agenda pessoal, e devolve um JSON com quatro campos.
- kind: "event" para um compromisso com dia marcado (consulta, reunião, aniversário, viagem); "task" para algo a fazer (comprar, pagar, ligar, enviar). Na dúvida, "task".
- title: o que fazer ou o compromisso, sem as palavras de data e hora, com a primeira letra maiúscula. Ex.: "dentista amanhã 15h" vira "Dentista".
- date: a data no formato AAAA-MM-DD, calculada a partir de hoje (informado na mensagem). "amanhã" é hoje + 1; um dia da semana ("sexta") é o próximo com esse nome depois de hoje. Sem data na frase, null.
- time: a hora de início no formato HH:MM, de 00:00 a 23:59 ("15h" vira "15:00"; "9 da noite" vira "21:00"). Sem hora na frase, null.
Um evento sempre tem data. Hora sem data não existe: sem data, time é null.`;

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    kind: { type: "string", enum: ["task", "event"] },
    title: { type: "string" },
    date: { type: ["string", "null"] },
    time: { type: ["string", "null"] },
  },
  required: ["kind", "title", "date", "time"],
  additionalProperties: false,
};

const weekdayFormat = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  timeZone: "America/Sao_Paulo",
});

export function buildCaptureRequest(
  text: string,
  now: Date,
): Anthropic.MessageCreateParamsNonStreaming {
  const today = todayInSaoPaulo(now);
  const weekday = weekdayFormat.format(now);
  return {
    model: MODEL,
    max_tokens: MAX_TOKENS,
    system: SYSTEM_PROMPT,
    messages: [
      { role: "user", content: `Hoje: ${today} (${weekday}).\nFrase: ${text}` },
    ],
    output_config: {
      // Frase curta e resposta na hora: o menor esforço responde mais rápido.
      effort: "low",
      format: { type: "json_schema", schema: RESPONSE_SCHEMA },
    },
  };
}

// Erros próprios, para a mensagem do SDK, que traz o corpo da resposta, não ir para o log.
export class ClaudeHttpError extends Error {
  constructor(readonly status: number) {
    super(`A API da Claude respondeu HTTP ${status}`);
    this.name = "ClaudeHttpError";
  }
}

export class ClaudeTimeoutError extends Error {
  constructor() {
    super(`A API da Claude não respondeu em ${CAPTURE_TIMEOUT_MS} ms`);
    this.name = "ClaudeTimeoutError";
  }
}

export type ClaudeReply = {
  // Texto da resposta; null quando ela não terminou normalmente (recusa, corte) ou não traz
  // um texto.
  content: string | null;
  // Custo em dólares; null quando falta a contagem de tokens ou ela não é válida.
  cost: number | null;
};

function isTokenCount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function costOf(usage: Partial<Anthropic.Usage> | undefined): number | null {
  const input = usage?.input_tokens;
  const output = usage?.output_tokens;
  if (!isTokenCount(input) || !isTokenCount(output)) return null;
  return input * INPUT_USD_PER_TOKEN + output * OUTPUT_USD_PER_TOKEN;
}

// Lança ClaudeHttpError fora de 2xx, ClaudeTimeoutError passados 8 segundos e o erro do SDK
// numa falha de rede. Uma resposta 2xx sempre volta, mesmo malformada, porque ela pode ter
// custado e precisa entrar no gasto.
export async function callClaude(
  config: ClaudeConfig,
  body: Anthropic.MessageCreateParamsNonStreaming,
): Promise<ClaudeReply> {
  const client = new Anthropic({
    apiKey: config.apiKey,
    authToken: null,
    baseURL: config.baseUrl,
    // Quem digitou está esperando: uma falha volta à captura normal, sem nova tentativa.
    maxRetries: 0,
  });
  // O prazo cobre também a leitura do corpo, por isso não é o `timeout` do SDK.
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(new ClaudeTimeoutError()),
    CAPTURE_TIMEOUT_MS,
  );

  try {
    // Entrada externa: os campos são conferidos, apesar do tipo do SDK.
    const message: Partial<Anthropic.Message> | null =
      await client.messages.create(body, { signal: controller.signal });

    // A resposta pode começar por blocos de raciocínio.
    const text = Array.isArray(message?.content)
      ? message.content.find((block) => block.type === "text")?.text
      : undefined;
    return {
      content:
        message?.stop_reason === "end_turn" && typeof text === "string"
          ? text
          : null,
      cost: costOf(message?.usage),
    };
  } catch (error) {
    if (controller.signal.aborted) throw controller.signal.reason;
    // O corpo 2xx não é JSON.
    if (error instanceof SyntaxError) return { content: null, cost: null };
    if (error instanceof Anthropic.APIError && error.status) {
      throw new ClaudeHttpError(error.status);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
