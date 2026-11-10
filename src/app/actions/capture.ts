"use server";

import { requireSession } from "@/lib/auth/session";
import { interpretCapture as interpret } from "@/lib/capture/interpret";
import type { Interpretation } from "@/lib/capture/interpretation";
import { logError } from "@/lib/log/log-error";
import { taskTitle } from "@/lib/tasks/schema";

// Interpretação da captura rápida (F14, SPEC-74). Exige a sessão (ADR 0003) e só interpreta:
// a gravação, depois do "Salvar", passa pelas actions de tarefa e de evento. A resposta não
// traz detalhe do erro, e o componente volta à F13 com qualquer falha.
export type InterpretResult =
  { ok: true; data: Interpretation } | { ok: false };

export async function interpretCapture(text: string): Promise<InterpretResult> {
  await requireSession();
  const parsed = taskTitle.safeParse(text);
  if (!parsed.success) return { ok: false };

  try {
    const data = await interpret(parsed.data);
    return data ? { ok: true, data } : { ok: false };
  } catch (error) {
    logError("capture.ai_failed", error);
    return { ok: false };
  }
}
