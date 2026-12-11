// Pedido para abrir o painel de uma tarefa recém-criada (#197). Quem duplica não é o dono
// da cópia: ela só chega à tela depois do refresh(), como outro TaskItem. O pedido guarda o
// id dela, e o TaskItem que o reconhece abre o painel e consome o pedido.

let requestedId: string | null = null;
const listeners = new Set<() => void>();

export function requestOpen(id: string) {
  requestedId = id;
  for (const listener of listeners) listener();
}

export function consumeOpenRequest(id: string) {
  if (requestedId !== id) return false;
  requestedId = null;
  for (const listener of listeners) listener();
  return true;
}

export function subscribeOpenRequest(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getOpenRequest() {
  return requestedId;
}
