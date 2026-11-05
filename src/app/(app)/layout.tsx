import { AppNav } from "@/components/app-nav";
import { OfflineNotice } from "@/components/offline-notice";

// Telas logadas (SPEC-24): a navegação principal e o espaço para ela. No celular, o
// conteúdo ganha um espaço embaixo para a barra inferior não cobrir o último item; no
// computador, ele começa depois da barra lateral de 260 px. O aviso sem internet fica
// dentro do conteúdo, para não cobrir a barra lateral.
export default function AppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <AppNav />
      <div className="flex flex-1 flex-col pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0 md:pl-[260px]">
        <OfflineNotice />
        {children}
      </div>
    </>
  );
}
