import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { listLists } from "@/app/actions/lists";
import { listTasks } from "@/app/actions/tasks";
import { SignOutButton } from "@/components/sign-out-button";
import { buttonVariants } from "@/components/ui/button";
import { todayInSaoPaulo } from "@/lib/tasks/format";

import { ListFilter, NO_LIST_PARAM, listHref } from "./list-filter";
import { TaskList } from "./task-list";

export const metadata: Metadata = {
  title: "Tarefas · kairo",
};

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export default function TasksPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 space-y-6 p-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Tarefas</h1>
        <div className="flex gap-2">
          <Link href="/" className={buttonVariants({ variant: "ghost" })}>
            Início
          </Link>
          <SignOutButton />
        </div>
      </header>
      {/* A leitura depende da sessão, então fica fora do shell estático (cacheComponents). */}
      <Suspense
        fallback={<p className="text-muted-foreground">Carregando tarefas…</p>}
      >
        <Tasks searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

// ?lista= ausente: todas; "sem-lista": só as sem lista; outro valor: o id de uma lista.
function parseListParam(value: string | string[] | undefined) {
  if (typeof value !== "string") return undefined;
  return value === NO_LIST_PARAM ? null : value;
}

async function Tasks({ searchParams }: { searchParams: SearchParams }) {
  const listId = parseListParam((await searchParams).lista);

  const lists = await listLists();
  if (!lists.ok) return <LoadError />;

  // Um id que não é de uma lista do usuário (outra conta, excluída ou inventado).
  if (listId && !lists.data.some((list) => list.id === listId)) {
    return (
      <div className="space-y-6">
        <ListFilter lists={lists.data} />
        <p role="alert" className="text-destructive">
          Lista não encontrada.{" "}
          <Link href={listHref()} className="underline underline-offset-4">
            Ver todas
          </Link>
        </p>
      </div>
    );
  }

  const [open, completed] = await Promise.all([
    listTasks({ status: "open", listId }),
    listTasks({ status: "completed", listId }),
  ]);

  if (!open.ok || !completed.ok) return <LoadError />;

  return (
    <TaskList
      open={open.data}
      completed={completed.data}
      today={todayInSaoPaulo()}
      lists={lists.data}
      activeListId={listId}
    />
  );
}

function LoadError() {
  return (
    <p role="alert" className="text-destructive">
      Não foi possível carregar as tarefas.
    </p>
  );
}
