import { Suspense } from "react";

import { getInboxCount } from "@/app/actions/tasks";
import { AppNav } from "@/components/app-nav";
import { KeyboardShortcuts } from "@/components/keyboard-shortcuts";
import { OfflineNotice } from "@/components/offline-notice";
import { QuickCaptureSlot } from "@/components/quick-capture-slot";

// Telas logadas (SPEC-24): a navegação principal e o espaço para ela. No celular, o
// conteúdo ganha um espaço embaixo para a barra inferior não cobrir o último item; no
// computador, ele começa depois da barra lateral de 260 px. O aviso sem internet fica
// dentro do conteúdo, para não cobrir a barra lateral. A captura rápida (SPEC-71) fica no
// topo do conteúdo só de Hoje e Semana (#105), no layout para não perder o estado ao navegar
// entre as duas. Os atalhos de teclado (#133) valem só nas telas logadas.
export default function AppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <KeyboardShortcuts />
      {/* A contagem depende da sessão, então fica fora do shell estático (cacheComponents):
          enquanto ela carrega, o menu aparece sem número (#140). */}
      <Suspense fallback={<AppNav />}>
        <AppNavWithInbox />
      </Suspense>
      <div className="flex flex-1 flex-col pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0 md:pl-[260px]">
        <OfflineNotice />
        <QuickCaptureSlot />
        {children}
      </div>
    </>
  );
}

// O número da caixa de entrada ao lado de "Tarefas" (#140). O refresh() das Server Actions
// de tarefas e de listas busca o layout de novo, e o número acompanha as mudanças.
async function AppNavWithInbox() {
  return <AppNav inboxCount={await getInboxCount()} />;
}
