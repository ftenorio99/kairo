import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { listLists } from "@/app/actions/lists";
import { getReminderSettings } from "@/app/actions/reminders";
import { listTasks } from "@/app/actions/tasks";
import { nowInSaoPaulo } from "@/lib/tasks/format";

import { loadListCounts } from "./list-counts";
import {
  INBOX_PARAM,
  ListFilter,
  NO_LIST_PARAM,
  OVERDUE_PARAM,
  listHref,
} from "./list-filter";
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
    <main className="mx-auto w-full max-w-[840px] flex-1 space-y-6 px-4 py-5 md:px-8 md:py-8">
      <header>
        <h1 className="text-3xl font-extrabold tracking-[-0.025em]">Tarefas</h1>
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

// ?lista= ausente: todas; "entrada": a caixa de entrada; "sem-lista": só as sem lista;
// "atrasadas": as atrasadas de todas as listas (#166); outro valor: o id de uma lista.
function parseListParam(value: string | string[] | undefined) {
  if (typeof value !== "string") return undefined;
  return value === NO_LIST_PARAM ? null : value;
}

async function Tasks({ searchParams }: { searchParams: SearchParams }) {
  const param = parseListParam((await searchParams).lista);
  const inbox = param === INBOX_PARAM;
  const overdue = param === OVERDUE_PARAM;
  // As atrasadas vêm de todas as listas; a TaskList separa pela data.
  const listId = inbox || overdue ? undefined : param;

  // As pendentes de cada lista (#147) vêm junto com as listas; uma falha nelas só tira os
  // números do filtro.
  const [lists, listCounts] = await Promise.all([
    listLists(),
    loadListCounts(),
  ]);
  if (!lists.ok) return <LoadError />;

  // O filtro só lista as ativas; as arquivadas seguem em lists.data para o nome nas tarefas.
  const activeLists = lists.data.filter((list) => !list.archivedAt);

  // Um id que não é de uma lista ativa do usuário (outra conta, excluída, arquivada ou inventado).
  if (listId && !activeLists.some((list) => list.id === listId)) {
    return (
      <div className="space-y-6">
        <ListFilter lists={activeLists} counts={listCounts} />
        <p role="alert" className="text-destructive">
          Lista não encontrada.{" "}
          <Link href={listHref()} className="underline underline-offset-4">
            Ver todas
          </Link>
        </p>
      </div>
    );
  }

  const [open, completed, settings] = await Promise.all([
    listTasks({ status: "open", listId, inbox }),
    listTasks({ status: "completed", listId, inbox }),
    getReminderSettings(),
  ]);

  if (!open.ok || !completed.ok) return <LoadError />;

  // Um único instante dá a data e a hora de agora (#150, CA5).
  const now = nowInSaoPaulo();
  return (
    <TaskList
      open={open.data}
      completed={completed.data}
      today={now.date}
      nowTime={now.time}
      lists={lists.data}
      listCounts={listCounts}
      activeListId={inbox || overdue ? param : listId}
      allDayTime={settings.ok ? settings.data.allDayTime : null}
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
