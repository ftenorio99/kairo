import type { Metadata } from "next";
import { Suspense } from "react";

import { getWeekAgenda } from "@/app/actions/agenda";

import { AppHeader } from "@/app/agenda/app-header";
import { DAY_PARAM } from "@/app/agenda/routes";
import { WeekView } from "@/app/agenda/week-view";

export const metadata: Metadata = {
  title: "Semana · kairo",
};

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

// Visão da semana (F4, SPEC-17): a semana de segunda a domingo que contém ?dia=.
export default function WeekPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <main className="mx-auto w-full max-w-[840px] flex-1 space-y-6 p-4">
      <AppHeader />
      {/* A leitura depende da sessão, então fica fora do shell estático (cacheComponents). */}
      <Suspense
        fallback={<p className="text-muted-foreground">Carregando a semana…</p>}
      >
        <Week searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Week({ searchParams }: { searchParams: SearchParams }) {
  const value = (await searchParams)[DAY_PARAM];
  const result = await getWeekAgenda({
    date: typeof value === "string" ? value : undefined,
  });

  if (!result.ok) {
    return (
      <p role="alert" className="text-destructive">
        Não foi possível carregar a semana.
      </p>
    );
  }
  return <WeekView agenda={result.data} />;
}
