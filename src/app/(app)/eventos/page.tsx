import type { Metadata } from "next";
import { Suspense } from "react";

import { listEvents } from "@/app/actions/events";
import { getReminderSettings } from "@/app/actions/reminders";
import { todayInSaoPaulo } from "@/lib/tasks/format";

import { EventList, PAST_PARAM } from "./event-list";

export const metadata: Metadata = {
  title: "Eventos · kairo",
};

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export default function EventsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <main className="mx-auto w-full max-w-[840px] flex-1 space-y-6 px-4 py-5 md:px-8 md:py-8">
      <header>
        <h1 className="text-3xl font-extrabold tracking-[-0.025em]">Eventos</h1>
      </header>
      {/* A leitura depende da sessão, então fica fora do shell estático (cacheComponents). */}
      <Suspense
        fallback={<p className="text-muted-foreground">Carregando eventos…</p>}
      >
        <Events searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

// ?periodo=passados mostra os passados; qualquer outro valor, os próximos.
async function Events({ searchParams }: { searchParams: SearchParams }) {
  const period =
    (await searchParams).periodo === PAST_PARAM ? "past" : "upcoming";

  const [result, settings] = await Promise.all([
    listEvents({ period }),
    getReminderSettings(),
  ]);
  if (!result.ok) {
    return (
      <p role="alert" className="text-destructive">
        Não foi possível carregar os eventos.
      </p>
    );
  }

  return (
    <EventList
      events={result.data}
      period={period}
      today={todayInSaoPaulo()}
      allDayTime={settings.ok ? settings.data.allDayTime : null}
    />
  );
}
