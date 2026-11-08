import type { Metadata } from "next";
import { Suspense } from "react";

import { getMonthAgenda } from "@/app/actions/agenda";

import { AppHeader } from "@/app/agenda/app-header";
import { DAY_PARAM } from "@/app/agenda/routes";
import { MonthView } from "@/app/agenda/month-view";

export const metadata: Metadata = {
  title: "Mês · kairo",
};

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

// Visão do mês (F8, SPEC-52): as semanas de segunda a domingo que contêm o mês de ?dia=.
export default function MonthPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <main className="mx-auto w-full max-w-[840px] flex-1 space-y-6 p-4">
      <AppHeader />
      {/* A leitura depende da sessão, então fica fora do shell estático (cacheComponents). */}
      <Suspense
        fallback={<p className="text-muted-foreground">Carregando o mês…</p>}
      >
        <Month searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Month({ searchParams }: { searchParams: SearchParams }) {
  const value = (await searchParams)[DAY_PARAM];
  const result = await getMonthAgenda({
    date: typeof value === "string" ? value : undefined,
  });

  if (!result.ok) {
    return (
      <p role="alert" className="text-destructive">
        Não foi possível carregar o mês.
      </p>
    );
  }
  return <MonthView agenda={result.data} />;
}
