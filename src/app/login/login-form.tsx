"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth/client";

export const INVALID_CREDENTIALS = "E-mail ou senha inválidos.";
export const TOO_MANY_ATTEMPTS =
  "Muitas tentativas. Tente de novo em alguns minutos.";
const UNEXPECTED_ERROR = "Não foi possível entrar. Tente de novo.";
const ERROR_ID = "login-error";
// 40 px de altura, para não diminuir o alvo de toque, e 16 px de texto também no computador
// (o Input base usa md:text-sm), como o campo de antes (SPEC-95).
const INPUT_CLASS = "h-10 md:text-base";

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

  // O login não diz qual campo errou: com erro, os dois ganham o contorno de erro do Input
  // (docs/design.md, "Campos de texto"), ligados à mensagem.
  const invalid = error ? true : undefined;
  const describedBy = error ? ERROR_ID : undefined;

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1">
        <label htmlFor="email" className="text-sm font-medium">
          E-mail
        </label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          aria-invalid={invalid}
          aria-describedby={describedBy}
          className={INPUT_CLASS}
        />
      </div>
      <div className="space-y-1">
        <label htmlFor="password" className="text-sm font-medium">
          Senha
        </label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          aria-invalid={invalid}
          aria-describedby={describedBy}
          className={INPUT_CLASS}
        />
      </div>
      {error && (
        <p id={ERROR_ID} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={pending}>
        Entrar
      </Button>
    </form>
  );
}
