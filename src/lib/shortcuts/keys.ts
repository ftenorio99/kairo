// Atalhos de teclado no computador (F22, #133 e #135). Fica fora de um módulo "use client",
// para os testes importarem as regras (lição da #16).

export type Shortcut =
  "new-task" | "search" | "today" | "month" | "week" | "tasks";

// O que importa do KeyboardEvent para decidir o atalho.
export type ShortcutKeyEvent = Pick<
  KeyboardEvent,
  | "key"
  | "ctrlKey"
  | "metaKey"
  | "altKey"
  | "repeat"
  | "isComposing"
  | "defaultPrevented"
  | "target"
>;

// Com e sem Caps Lock: a tecla chega como "n" ou "N".
const SHORTCUTS: Readonly<Record<string, Shortcut>> = {
  n: "new-task",
  k: "search",
  t: "today",
  m: "month",
  s: "week",
  l: "tasks",
};

// Elemento que marca uma confirmação aberta fora de um diálogo (a da captura rápida).
export const SHORTCUTS_BLOCKED_ATTR = "data-shortcuts-blocked";

// Foco num campo onde se digita: input, textarea, select ou contenteditable.
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.matches("input, textarea, select")) return true;
  if (target instanceof HTMLElement && target.isContentEditable) return true;
  // O jsdom não calcula o isContentEditable: o atributo cobre o alvo e os ancestrais.
  return (
    target.closest('[contenteditable]:not([contenteditable="false"])') !== null
  );
}

// Um diálogo aberto (o Sheet é um `role="dialog"`) ou a confirmação da captura rápida:
// trocar de tela agora perderia o que está no formulário.
export function hasBlockingOverlay(doc: Document): boolean {
  return (
    doc.querySelector(`[role="dialog"], [${SHORTCUTS_BLOCKED_ATTR}]`) !== null
  );
}

// O atalho da tecla, ou null quando ela não é atalho ou não pode disparar agora.
export function shortcutFor(
  event: ShortcutKeyEvent,
  blocked: boolean,
): Shortcut | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  if (event.repeat || event.isComposing || event.defaultPrevented) return null;
  if (blocked || isEditableTarget(event.target)) return null;
  return SHORTCUTS[event.key.toLowerCase()] ?? null;
}
