import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { listEvents } from "@/app/actions/events";
import { SignOutButton } from "@/components/sign-out-button";
import { buttonVariants } from "@/components/ui/button";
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
    <main className="mx-auto w-full max-w-2xl flex-1 space-y-6 p-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Eventos</h1>
        <div className="flex gap-2">
          <Link href="/" className={buttonVariants({ variant: "ghost" })}>
            Início
          </Link>
          <SignOutButton />
        </div>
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

  const result = await listEvents({ period });
  if (!result.ok) {
    return (
      <p role="alert" className="text-destructive">
        Não foi possível carregar os eventos.
      </p>
    );
  }

  return (
    <EventList events={result.data} period={period} today={todayInSaoPaulo()} />
  );
}
