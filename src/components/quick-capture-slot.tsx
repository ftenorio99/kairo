"use client";

import { usePathname } from "next/navigation";

import { QuickCapture } from "@/components/quick-capture";
import { showsQuickCapture } from "@/lib/capture/screens";

// Mostra a captura rápida só em Hoje e Semana (#105). Fica no layout, para o texto
// digitado não se perder ao ir de uma dessas telas para a outra.
export function QuickCaptureSlot() {
  const pathname = usePathname();
  return showsQuickCapture(pathname) ? <QuickCapture /> : null;
}
