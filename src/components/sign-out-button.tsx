"use client";

import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth/client";

export function SignOutButton() {
  const router = useRouter();

  async function handleClick() {
    await authClient.signOut();
    router.replace("/login");
  }

  return (
    <Button variant="outline" onClick={handleClick}>
      Sair
    </Button>
  );
}
