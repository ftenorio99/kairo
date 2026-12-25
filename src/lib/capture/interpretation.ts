import { z } from "zod";

import { addOneHour, formatEventRange } from "@/lib/events/format";
import type { createEventInput } from "@/lib/events/schema";
import { formatDue } from "@/lib/tasks/format";
import type { createTaskInput } from "@/lib/tasks/schema";
import { taskTitle } from "@/lib/tasks/schema";

// Interpretação de uma frase da captura rápida (F14, SPEC-74). A resposta do modelo é
// entrada externa: passa pelo zod mesmo com o esquema imposto pela API da Claude, e qualquer desvio a
// torna inválida. Este módulo roda também no navegador (painel de confirmação).

export type Interpretation =
  | { kind: "task"; title: string; date: string | null; time: string | null }
  | { kind: "event"; title: string; date: string; time: string | null };

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

const interpretationSchema = z
  .object({
    kind: z.enum(["task", "event"]),
    title: taskTitle,
    date: z.iso.date().nullable(),
    time: z.string().regex(TIME_PATTERN).nullable(),
  })
  .strict()
  .refine((value) => value.time === null || value.date !== null, {
    message: "hora sem data",
    path: ["time"],
  })
  .refine((value) => value.kind === "task" || value.date !== null, {
    message: "evento sem data",
    path: ["date"],
  });

export type ParseResult =
  { ok: true; data: Interpretation } | { ok: false; reason: string };

// O motivo só cita os campos com erro, nunca os valores: ele vai para o log, que não pode
// conter a frase nem a resposta do modelo.
export function parseInterpretation(content: string | null): ParseResult {
  if (content === null) return { ok: false, reason: "sem conteúdo" };

  let json: unknown;
  try {
    json = JSON.parse(content);
  } catch {
    return { ok: false, reason: "conteúdo não é JSON" };
  }

  const parsed = interpretationSchema.safeParse(json);
  if (!parsed.success) {
    const fields = [
      ...new Set(
        parsed.error.issues.map((issue) => issue.path.join(".") || "raiz"),
      ),
    ];
    return { ok: false, reason: `campos inválidos: ${fields.join(", ")}` };
  }
  return { ok: true, data: parsed.data as Interpretation };
}

// Só os campos da tabela da spec: nada de lista, descrição, lembrete ou repetição. Sem
// data, a tarefa fica igual à da F13 (caixa de entrada).
export function toTaskInput(
  interpretation: Interpretation & { kind: "task" },
): z.input<typeof createTaskInput> {
  const input: z.input<typeof createTaskInput> = {
    title: interpretation.title,
  };
  if (interpretation.date !== null) input.dueDate = interpretation.date;
  if (interpretation.time !== null) input.dueTime = interpretation.time;
  return input;
}

// Com hora, o evento dura 1 hora, como no formulário de evento; passando da meia-noite, o
// fim cai no dia seguinte. Sem hora, é de dia inteiro (ADR 0006).
export function toEventInput(
  interpretation: Interpretation & { kind: "event" },
): z.input<typeof createEventInput> {
  const { title, date, time } = interpretation;
  if (time === null) {
    return {
      title,
      allDay: true,
      startDate: date,
      startTime: null,
      endDate: date,
      endTime: null,
    };
  }

  const end = addOneHour(date, time);
  return {
    title,
    allDay: false,
    startDate: date,
    startTime: time,
    endDate: end.date,
    endTime: end.time,
  };
}

export type InterpretationSummary = {
  kind: "Tarefa" | "Evento";
  title: string;
  when: string;
};

// Texto do painel de confirmação, com as datas no formato das telas de tarefas e eventos.
export function describeInterpretation(
  interpretation: Interpretation,
  today: string,
): InterpretationSummary {
  if (interpretation.kind === "task") {
    return {
      kind: "Tarefa",
      title: interpretation.title,
      when:
        formatDue(interpretation.date, interpretation.time, today) ??
        "sem data",
    };
  }

  const input = toEventInput(interpretation);
  return {
    kind: "Evento",
    title: interpretation.title,
    when: formatEventRange(
      {
        allDay: input.allDay,
        startDate: input.startDate,
        startTime: input.startTime ?? null,
        endDate: input.endDate,
        endTime: input.endTime ?? null,
      },
      today,
    ),
  };
}
