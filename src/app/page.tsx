import Link from "next/link";

import { SignOutButton } from "@/components/sign-out-button";
import { buttonVariants } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col">
      <header className="flex justify-end gap-2 p-4">
        <Link href="/tarefas" className={buttonVariants({ variant: "ghost" })}>
          Tarefas
        </Link>
        <Link href="/eventos" className={buttonVariants({ variant: "ghost" })}>
          Eventos
        </Link>
        <SignOutButton />
      </header>
      <div className="flex flex-1 items-center justify-center">
        <h1 className="text-4xl font-semibold tracking-tight">kairo</h1>
      </div>
    </main>
  );
}
