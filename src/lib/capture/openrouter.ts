import { todayInSaoPaulo } from "@/lib/tasks/format";

import type { OpenRouterConfig } from "./config";

// Cliente do OpenRouter para a captura rápida (F14, SPEC-74, ADR 0017). Só a frase e a data
// de hoje em America/Sao_Paulo vão no pedido: nada da conta do usuário.

export const CAPTURE_TIMEOUT_MS = 8000;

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
} as const;

const weekdayFormat = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  timeZone: "America/Sao_Paulo",
});

export type CaptureRequest = {
  model: string;
  messages: { role: "system" | "user"; content: string }[];
  response_format: {
    type: "json_schema";
    json_schema: { name: string; strict: true; schema: typeof RESPONSE_SCHEMA };
  };
  temperature: number;
  // Só roteia para provedores que aceitam o response_format.
  provider: { require_parameters: true };
};

export function buildCaptureRequest(
  text: string,
  now: Date,
  model: string,
): CaptureRequest {
  const today = todayInSaoPaulo(now);
  const weekday = weekdayFormat.format(now);
  return {
    model,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: `Hoje: ${today} (${weekday}).\nFrase: ${text}` },
    ],
    response_format: {
      type: "json_schema",
      json_schema: { name: "capture", strict: true, schema: RESPONSE_SCHEMA },
    },
    temperature: 0,
    provider: { require_parameters: true },
  };
}

export class OpenRouterHttpError extends Error {
  constructor(readonly status: number) {
    super(`OpenRouter respondeu HTTP ${status}`);
    this.name = "OpenRouterHttpError";
  }
}

export class OpenRouterTimeoutError extends Error {
  constructor() {
    super(`OpenRouter não respondeu em ${CAPTURE_TIMEOUT_MS} ms`);
    this.name = "OpenRouterTimeoutError";
  }
}

export type OpenRouterReply = {
  // Conteúdo da primeira escolha; null quando a resposta 2xx não traz um texto.
  content: string | null;
  // `usage.cost` em dólares; null quando falta ou não é um número válido.
  cost: number | null;
};

type CompletionBody = {
  choices?: { message?: { content?: unknown } }[];
  usage?: { cost?: unknown };
};

// Lança OpenRouterHttpError fora de 2xx, OpenRouterTimeoutError passados 8 segundos e o
// erro do fetch numa falha de rede. Uma resposta 2xx sempre volta, mesmo malformada,
// porque ela pode ter custado e precisa entrar no gasto.
export async function callOpenRouter(
  config: OpenRouterConfig,
  body: CaptureRequest,
): Promise<OpenRouterReply> {
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(new OpenRouterTimeoutError()),
    CAPTURE_TIMEOUT_MS,
  );

  try {
    const response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) throw new OpenRouterHttpError(response.status);

    let json: CompletionBody;
    try {
      json = (await response.json()) as CompletionBody;
    } catch {
      // O corpo não é JSON, ou o tempo acabou no meio da leitura.
      if (controller.signal.aborted) throw controller.signal.reason;
      return { content: null, cost: null };
    }

    const content = json?.choices?.[0]?.message?.content;
    const cost = json?.usage?.cost;
    return {
      content: typeof content === "string" ? content : null,
      cost:
        typeof cost === "number" && Number.isFinite(cost) && cost >= 0
          ? cost
          : null,
    };
  } catch (error) {
    if (controller.signal.aborted) throw controller.signal.reason;
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
