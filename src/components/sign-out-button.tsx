"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth/client";

// No nav (SPEC-24), recebe a classe de item e o ícone junto do texto "Sair".
export function SignOutButton({
  className,
  children = "Sair",
}: {
  className?: string;
  children?: ReactNode;
}) {
  const router = useRouter();

  async function handleClick() {
    await authClient.signOut();
    router.replace("/login");
  }

  return (
    <Button variant="outline" className={className} onClick={handleClick}>
      {children}
    </Button>
  );
}
