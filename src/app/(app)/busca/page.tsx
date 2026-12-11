import type { Metadata } from "next";
import { Suspense } from "react";

import { listLists } from "@/app/actions/lists";
import { getReminderSettings } from "@/app/actions/reminders";
import { search } from "@/app/actions/search";
import { Button } from "@/components/ui/button";
import { nowInSaoPaulo } from "@/lib/tasks/format";

import { SearchField } from "./search-field";
import { SearchResults } from "./search-results";

export const metadata: Metadata = {
  title: "Buscar · kairo",
};

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

// Tela de busca (F15, SPEC-72): o texto fica no ?q=, e o formulário é um GET comum.
export default function SearchPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <main className="mx-auto w-full max-w-[840px] flex-1 space-y-6 px-4 py-5 md:px-8 md:py-8">
      <header>
        <h1 className="text-3xl font-extrabold tracking-[-0.025em]">Buscar</h1>
      </header>
      {/* A leitura depende da sessão e do ?q=, então fica fora do shell estático (cacheComponents). */}
      <Suspense fallback={<p className="text-muted-foreground">Buscando…</p>}>
        <Search searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Search({ searchParams }: { searchParams: SearchParams }) {
  const value = (await searchParams).q;
  const q = typeof value === "string" ? value : "";

  const [result, lists, settings] = await Promise.all([
    search({ q }),
    listLists(),
    getReminderSettings(),
  ]);

  // Um único instante dá a data e a hora de agora (#150, CA5).
  const now = nowInSaoPaulo();
  return (
    <div className="space-y-6">
      <form role="search" action="/busca" className="flex gap-2">
        {/* Sem key={q}: remontar o campo ao limpar a busca tiraria o foco dele (#162). */}
        <SearchField defaultValue={q.trim()} />
        <Button type="submit" className="h-9">
          Buscar
        </Button>
      </form>
      {result.ok ? (
        <SearchResults
          results={result.data}
          today={now.date}
          nowTime={now.time}
          lists={lists.ok ? lists.data : []}
          allDayTime={settings.ok ? settings.data.allDayTime : null}
        />
      ) : (
        <p role="alert" className="text-destructive">
          Não foi possível buscar.
        </p>
      )}
    </div>
  );
}
