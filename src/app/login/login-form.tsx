"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth/client";

export const INVALID_CREDENTIALS = "E-mail ou senha inválidos.";
export const TOO_MANY_ATTEMPTS =
  "Muitas tentativas. Tente de novo em alguns minutos.";
const UNEXPECTED_ERROR = "Não foi possível entrar. Tente de novo.";

function errorMessage(status: number) {
  if (status === 429) return TOO_MANY_ATTEMPTS;
  if (status === 401 || status === 400) return INVALID_CREDENTIALS;
  return UNEXPECTED_ERROR;
}

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);

    const { error } = await authClient.signIn.email({
      email: String(form.get("email")),
      password: String(form.get("password")),
    });

    if (error) {
      setError(errorMessage(error.status));
      setPending(false);
      return;
    }
    router.replace("/");
  }

  const inputClass =
    "w-full border border-input bg-background px-3 py-2 text-base outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-ring";

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1">
        <label htmlFor="email" className="text-sm font-medium">
          E-mail
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          className={inputClass}
        />
      </div>
      <div className="space-y-1">
        <label htmlFor="password" className="text-sm font-medium">
          Senha
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={inputClass}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={pending}>
        Entrar
      </Button>
    </form>
  );
}
