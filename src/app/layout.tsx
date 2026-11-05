import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Geist } from "next/font/google";

import { OfflineNotice } from "@/components/offline-notice";
import { ServiceWorkerRegistration } from "@/components/service-worker-registration";
import { cn } from "@/lib/utils";

const geist = Geist({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: "kairo",
  description: "Agenda pessoal e lista de tarefas.",
};

// viewport-fit=cover deixa o env(safe-area-inset-*) valer na barra inferior (SPEC-24).
export const viewport: Viewport = {
  themeColor: "#2563EB",
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="pt-BR"
      className={cn("h-full antialiased", "font-sans", geist.variable)}
    >
      <head>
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
        <OfflineNotice />
        <ServiceWorkerRegistration />
        {children}
      </body>
    </html>
  );
}
