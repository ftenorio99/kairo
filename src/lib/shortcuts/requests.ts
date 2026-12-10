// Pedido de um atalho para a tela de destino (#133): abrir o painel "Nova tarefa" ou pôr o
// foco na busca. Fica em memória no cliente porque sobrevive à navegação do App Router sem
// mudar o endereço; um parâmetro na URL ficaria no histórico e reabriria o painel ao voltar.

export type ShortcutRequest = "new-task" | "search-focus";

let pending: ShortcutRequest | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getSnapshot(): ShortcutRequest | null {
  return pending;
}

export function getServerSnapshot(): ShortcutRequest | null {
  return null;
}

// Um pedido por vez: o mais recente substitui o anterior.
export function request(kind: ShortcutRequest) {
  pending = kind;
  notify();
}

// Descarta o pedido pendente, quando o atalho seguinte leva a outra tela.
export function clear() {
  if (pending === null) return;
  pending = null;
  notify();
}

// Atende o pedido, se ele for deste tipo: devolve true uma única vez.
export function consume(kind: ShortcutRequest): boolean {
  if (pending !== kind) return false;
  pending = null;
  notify();
  return true;
}
