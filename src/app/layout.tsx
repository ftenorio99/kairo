import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Archivo, JetBrains_Mono } from "next/font/google";

import { ServiceWorkerRegistration } from "@/components/service-worker-registration";
import { THEME_SCRIPT } from "@/lib/theme/theme-script";
import { cn } from "@/lib/utils";

// Fontes variáveis, auto-hospedadas pelo next/font (SPEC-91): um arquivo cobre todos os pesos.
const archivo = Archivo({ subsets: ["latin"], variable: "--font-sans" });
const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "kairo",
  description: "Agenda pessoal e lista de tarefas.",
};

// viewport-fit=cover deixa o env(safe-area-inset-*) valer na barra inferior (SPEC-24).
// O theme-color segue o esquema do aparelho (SPEC-73), não a escolha fixada em Ajustes.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#c8102e" },
    { media: "(prefers-color-scheme: dark)", color: "#121212" },
  ],
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    // O script do tema muda a classe e o color-scheme do <html> antes da hidratação.
    <html
      lang="pt-BR"
      className={cn(
        "h-full antialiased",
        "font-sans",
        archivo.variable,
        jetbrainsMono.variable,
      )}
      suppressHydrationWarning
    >
      <head>
        {/* Tema antes da primeira pintura (SPEC-73): sem ele, a página abriria clara. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        {/* Link escrito à mão, e não pelo metadata, para levar crossorigin="use-credentials":
            sem ele, o Chrome não manda a senha da Access List da homologação ao buscar o
            manifesto (ADR 0009). */}
        <link
          rel="manifest"
          href="/manifest.webmanifest"
          crossOrigin="use-credentials"
        />
      </head>
      <body className="flex min-h-full flex-col">
        <ServiceWorkerRegistration />
        {children}
      </body>
    </html>
  );
}
