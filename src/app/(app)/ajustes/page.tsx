import type { Metadata } from "next";
import { Suspense } from "react";

import { getApiTokens } from "@/app/actions/api-tokens";
import { getPushStatus } from "@/app/actions/push";
import { getReminderSettings } from "@/app/actions/reminders";

import { ApiTokenSettings } from "./api-token-settings";
import { PushSettings } from "./push-settings";
import { ReminderSettings } from "./reminder-settings";
import { ThemeSettings } from "./theme-settings";

export const metadata: Metadata = {
  title: "Ajustes · kairo",
};

// Tela de ajustes (SPEC-25). Nasce com as notificações e ganha os lembretes (SPEC-26), os tokens de API (SPEC-69)
// e a aparência (SPEC-73), a primeira seção.
export default function SettingsPage() {
  return (
    <main className="mx-auto w-full max-w-[840px] flex-1 space-y-6 p-4">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Ajustes</h1>
      </header>
      {/* A escolha do tema fica no navegador e não depende da sessão: fora do Suspense. */}
      <section aria-labelledby="aparencia" className="space-y-3">
        <h2 id="aparencia" className="text-lg font-semibold">
          Aparência
        </h2>
        <ThemeSettings />
      </section>
      <section aria-labelledby="notificacoes" className="space-y-3">
        <h2 id="notificacoes" className="text-lg font-semibold">
          Notificações
        </h2>
        {/* A leitura depende da sessão e das variáveis do servidor em tempo de execução,
            então fica fora do shell estático (cacheComponents). */}
        <Suspense
          fallback={<p className="text-muted-foreground">Carregando…</p>}
        >
          <Notifications />
        </Suspense>
      </section>
      <section aria-labelledby="lembretes" className="space-y-3">
        <h2 id="lembretes" className="text-lg font-semibold">
          Lembretes
        </h2>
        <Suspense
          fallback={<p className="text-muted-foreground">Carregando…</p>}
        >
          <Reminders />
        </Suspense>
      </section>
      <section aria-labelledby="tokens-de-api" className="space-y-3">
        <h2 id="tokens-de-api" className="text-lg font-semibold">
          Tokens de API
        </h2>
        <Suspense
          fallback={<p className="text-muted-foreground">Carregando…</p>}
        >
          <ApiTokens />
        </Suspense>
      </section>
    </main>
  );
}

async function Notifications() {
  const result = await getPushStatus();
  if (!result.ok) {
    return (
      <p role="alert" className="text-destructive">
        Não foi possível carregar as notificações.
      </p>
    );
  }
  return (
    <PushSettings
      publicKey={result.data.publicKey}
      initialCount={result.data.count}
    />
  );
}

async function Reminders() {
  const result = await getReminderSettings();
  if (!result.ok) {
    return (
      <p role="alert" className="text-destructive">
        Não foi possível carregar os lembretes.
      </p>
    );
  }
  return <ReminderSettings initialAllDayTime={result.data.allDayTime} />;
}

async function ApiTokens() {
  const result = await getApiTokens();
  if (!result.ok) {
    return (
      <p role="alert" className="text-destructive">
        Não foi possível carregar os tokens.
      </p>
    );
  }
  return <ApiTokenSettings initialTokens={result.data} />;
}
