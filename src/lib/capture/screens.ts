// Telas que mostram a captura rápida (#105): só Hoje e Semana. Nas outras, o campo no topo
// era confundido com a busca ou com os formulários e criava tarefas sem querer. Fica fora
// de um módulo "use client", para os testes importarem a regra (lição da #16).
export const CAPTURE_PATHS = ["/", "/semana"] as const;

// O usePathname não traz a query string: "/?dia=…" chega como "/".
export function showsQuickCapture(pathname: string): boolean {
  return (CAPTURE_PATHS as readonly string[]).includes(pathname);
}
