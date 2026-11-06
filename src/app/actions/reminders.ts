"use server";

import type { z } from "zod";

import { requireSession } from "@/lib/auth/session";
import {
  reminderSettingsInput,
  type ReminderSettings,
} from "@/lib/reminders/schema";
import * as service from "@/lib/reminders/service";
import { fieldErrors } from "@/lib/tasks/schema";
import type { ActionResult } from "@/lib/tasks/types";

// Server Actions da seção Lembretes dos Ajustes (SPEC-26), no padrão do ADR 0004: sessão
// antes de tudo (ADR 0003), validação com zod e o serviço. Sem refresh(): a tela atualiza o
// próprio estado com o resultado.

export async function getReminderSettings(): Promise<
  ActionResult<ReminderSettings>
> {
  const session = await requireSession();
  return {
    ok: true,
    data: {
      allDayTime: await service.getAllDayReminderTime(session.user.id),
    },
  };
}

export async function saveReminderSettings(
  input: z.input<typeof reminderSettingsInput>,
): Promise<ActionResult<ReminderSettings>> {
  const session = await requireSession();
  const parsed = reminderSettingsInput.safeParse(input);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };

  return {
    ok: true,
    data: {
      allDayTime: await service.setAllDayReminderTime(
        session.user.id,
        parsed.data.allDayTime,
      ),
    },
  };
}
