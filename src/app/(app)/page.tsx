import { Suspense } from "react";

import { getDayAgenda } from "@/app/actions/agenda";
import { getReminderSettings } from "@/app/actions/reminders";

import { DayView } from "@/app/agenda/day-view";
import { DAY_PARAM } from "@/app/agenda/routes";
import { timeInSaoPaulo } from "@/lib/tasks/format";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

// Tela inicial: a visão do dia (F4, SPEC-17). ?dia=AAAA-MM-DD escolhe o dia.
export default function Home({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="mx-auto w-full max-w-[840px] flex-1 space-y-6 px-4 pt-3 pb-5 md:px-8 md:pt-4 md:pb-8">
      {/* A leitura depende da sessão, então fica fora do shell estático (cacheComponents). */}
      <Suspense
        fallback={<p className="text-muted-foreground">Carregando o dia…</p>}
      >
        <Day searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Day({ searchParams }: { searchParams: SearchParams }) {
  const value = (await searchParams)[DAY_PARAM];
  // Os Ajustes do lembrete "no dia anterior" vão para o formulário de evento (SPEC-50).
  const [result, settings] = await Promise.all([
    getDayAgenda({ date: typeof value === "string" ? value : undefined }),
    getReminderSettings(),
  ]);

  if (!result.ok) {
    return (
      <p role="alert" className="text-destructive">
        Não foi possível carregar o dia.
      </p>
    );
  }
  return (
    <DayView
      agenda={result.data}
      nowTime={timeInSaoPaulo()}
      allDayTime={settings.ok ? settings.data.allDayTime : null}
    />
  );
}
