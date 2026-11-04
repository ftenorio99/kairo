import Link from "next/link";

import { SignOutButton } from "@/components/sign-out-button";
import { buttonVariants } from "@/components/ui/button";

// Cabeçalho das visões da agenda: o nome do app e os atalhos para as listas.
export function AppHeader() {
  return (
    <header className="flex flex-wrap items-center justify-between gap-2">
      <h1 className="text-2xl font-semibold tracking-tight">kairo</h1>
      <div className="flex flex-wrap gap-2">
        <Link href="/tarefas" className={buttonVariants({ variant: "ghost" })}>
          Tarefas
        </Link>
        <Link href="/eventos" className={buttonVariants({ variant: "ghost" })}>
          Eventos
        </Link>
        <SignOutButton />
      </div>
    </header>
  );
}
