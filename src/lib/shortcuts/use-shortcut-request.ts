import { useEffect, useEffectEvent } from "react";

import { consume, subscribe, type ShortcutRequest } from "./requests";

// Atende o pedido de um atalho (#133) ao montar, se ele já estava pendente (o atalho levou a
// esta tela), e enquanto a tela estiver aberta.
export function useShortcutRequest(
  kind: ShortcutRequest,
  onRequest: () => void,
) {
  const handle = useEffectEvent(onRequest);

  useEffect(() => {
    function take() {
      if (consume(kind)) handle();
    }
    take();
    return subscribe(take);
  }, [kind]);
}
