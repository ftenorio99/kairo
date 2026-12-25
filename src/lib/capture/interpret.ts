import { logError } from "@/lib/log/log-error";

import { buildCaptureRequest, callClaude } from "./claude";
import { getClaudeConfig } from "./config";
import { parseInterpretation, type Interpretation } from "./interpretation";
import { capReached, FALLBACK_COST_USD, recordUsage } from "./usage";

// Interpreta uma frase da captura rápida (F14, SPEC-74). Devolve null em qualquer falha: sem
// chave, teto atingido, erro, demora ou resposta inválida. Aí a captura volta à F13. O log
// nunca leva a frase nem a resposta do modelo.
export async function interpretCapture(
  text: string,
  now: Date = new Date(),
): Promise<Interpretation | null> {
  const config = getClaudeConfig();
  if (!config) return null;
  if (await capReached(now)) return null;

  let reply;
  try {
    reply = await callClaude(config, buildCaptureRequest(text, now));
  } catch (error) {
    logError("capture.ai_failed", error, {
      status:
        error instanceof Error && "status" in error
          ? Number(error.status)
          : undefined,
    });
    return null;
  }

  // Toda resposta 2xx pode ter custado, mesmo inválida.
  await recordUsage(reply.cost ?? FALLBACK_COST_USD, now);

  const parsed = parseInterpretation(reply.content);
  if (!parsed.ok) {
    logError("capture.ai_invalid", new Error(parsed.reason));
    return null;
  }
  return parsed.data;
}
