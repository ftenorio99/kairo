import { Suspense } from "react";

import { getDayAgenda } from "@/app/actions/agenda";

import { AppHeader } from "@/app/agenda/app-header";
import { DayView } from "@/app/agenda/day-view";
import { DAY_PARAM } from "@/app/agenda/routes";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

// Tela inicial: a visão do dia (F4, SPEC-17). ?dia=AAAA-MM-DD escolhe o dia.
export default function Home({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="mx-auto w-full max-w-[840px] flex-1 space-y-6 p-4">
      <AppHeader />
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
  const result = await getDayAgenda({
    date: typeof value === "string" ? value : undefined,
  });

  if (!result.ok) {
    return (
      <p role="alert" className="text-destructive">
        Não foi possível carregar o dia.
      </p>
    );
  }
  return <DayView agenda={result.data} />;
}
