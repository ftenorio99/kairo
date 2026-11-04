"use server";

import { refresh } from "next/cache";
import type { z } from "zod";

import { requireSession } from "@/lib/auth/session";
import {
  createEventInput,
  eventId,
  fieldErrors,
  listEventsInput,
  updateEventInput,
} from "@/lib/events/schema";
import * as service from "@/lib/events/service";
import type { ActionResult, CalendarEvent } from "@/lib/events/types";
import { todayInSaoPaulo } from "@/lib/tasks/format";

// Server Actions dos eventos (docs/adr/0004-padrao-de-dados-e-mutacoes.md): cada uma
// exige a sessão antes de tudo (ADR 0003), valida a entrada e delega ao serviço.
// Só as mutações bem-sucedidas chamam refresh().

const NOT_FOUND: ActionResult<never> = {
  ok: false,
  errors: { id: ["Evento não encontrado."] },
};

function found(result: CalendarEvent | null): ActionResult<CalendarEvent> {
  if (!result) return NOT_FOUND;
  refresh();
  return { ok: true, data: result };
}

export async function createEvent(
  input: z.input<typeof createEventInput>,
): Promise<ActionResult<CalendarEvent>> {
  const session = await requireSession();
  const parsed = createEventInput.safeParse(input);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };

  const created = await service.createEvent(session.user.id, parsed.data);
  refresh();
  return { ok: true, data: created };
}

export async function updateEvent(
  input: z.input<typeof updateEventInput>,
): Promise<ActionResult<CalendarEvent>> {
  const session = await requireSession();
  const parsed = updateEventInput.safeParse(input);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };

  const { id, ...fields } = parsed.data;
  return found(await service.updateEvent(session.user.id, id, fields));
}

export async function deleteEvent(
  id: string,
): Promise<ActionResult<CalendarEvent>> {
  const session = await requireSession();
  const parsed = eventId.safeParse(id);
  if (!parsed.success) return NOT_FOUND;

  return found(await service.deleteEvent(session.user.id, parsed.data));
}

// "Hoje" é calculado no servidor, no fuso America/Sao_Paulo (ADR 0004).
export async function listEvents(
  input?: z.input<typeof listEventsInput>,
): Promise<ActionResult<CalendarEvent[]>> {
  const session = await requireSession();
  const parsed = listEventsInput.safeParse(input);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };

  return {
    ok: true,
    data: await service.listEvents(session.user.id, {
      period: parsed.data.period,
      today: todayInSaoPaulo(),
    }),
  };
}
