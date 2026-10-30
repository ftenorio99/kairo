import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { listTasks } from "@/app/actions/tasks";
import { SignOutButton } from "@/components/sign-out-button";
import { buttonVariants } from "@/components/ui/button";
import { todayInSaoPaulo } from "@/lib/tasks/format";

import { TaskList } from "./task-list";

export const metadata: Metadata = {
  title: "Tarefas · kairo",
};

export default function TasksPage() {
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
        <Tasks />
      </Suspense>
    </main>
  );
}

async function Tasks() {
  const [open, completed] = await Promise.all([
    listTasks({ status: "open" }),
    listTasks({ status: "completed" }),
  ]);

  if (!open.ok || !completed.ok) {
    return (
      <p role="alert" className="text-destructive">
        Não foi possível carregar as tarefas.
      </p>
    );
  }

  return (
    <TaskList
      open={open.data}
      completed={completed.data}
      today={todayInSaoPaulo()}
    />
  );
}
