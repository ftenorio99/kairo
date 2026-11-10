"use server";

import { z } from "zod";

import { requireSession } from "@/lib/auth/session";
import * as events from "@/lib/events/service";
import type { CalendarEvent } from "@/lib/events/types";
import { normalizeSearch } from "@/lib/search/normalize";
import { todayInSaoPaulo } from "@/lib/tasks/format";
import * as tasks from "@/lib/tasks/service";
import type { ActionResult, Task } from "@/lib/tasks/types";

// Busca de tarefas e eventos (F15, SPEC-72). Exige a sessão (ADR 0003); o texto passa por
// normalizeSearch, que corta as pontas, ignora o que passa de 200 caracteres e tira os acentos.

const searchInput = z.object({ q: z.string({ error: "Busca inválida." }) });

export type SearchResults = {
  query: string;
  tasks: { open: Task[]; completed: Task[] };
  events: { upcoming: CalendarEvent[]; past: CalendarEvent[] };
};

// null: texto vazio ou só com espaços, sem consulta.
export async function search(
  input: z.input<typeof searchInput>,
): Promise<ActionResult<SearchResults | null>> {
  const session = await requireSession();
  const parsed = searchInput.safeParse(input);
  if (!parsed.success) {
    return { ok: false, errors: z.flattenError(parsed.error).fieldErrors };
  }

  const query = normalizeSearch(parsed.data.q);
  if (query === null) return { ok: true, data: null };

  const [foundTasks, foundEvents] = await Promise.all([
    tasks.searchTasks(session.user.id, query),
    events.searchEvents(session.user.id, { query, today: todayInSaoPaulo() }),
  ]);
  return {
    ok: true,
    data: {
      query: parsed.data.q.trim(),
      tasks: foundTasks,
      events: foundEvents,
    },
  };
}
