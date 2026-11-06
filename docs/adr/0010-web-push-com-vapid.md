# ADR 0010: Web Push com a biblioteca web-push, chaves VAPID em tempo de execução e inscrições sem exclusão lógica

**Status:** proposto · **Data:** 2026-11-06 · **Origem:** issue #25

## Contexto

A F5 do PRD pede notificações no celular (Chrome no Android) e no navegador do computador, e os requisitos não funcionais pedem lembretes com atraso de no máximo 1 minuto. A #25 cria o canal (inscrição e envio), a #26 o agendador e a #27 os vários lembretes por item: as três dependem das mesmas escolhas. Pesam três restrições:

- a imagem Docker é gerada fora do servidor e serve a qualquer ambiente (ADR 0007), então uma variável `NEXT_PUBLIC_` seria embutida no build;
- o service worker é um arquivo estático, sem cache, em `public/sw.js` (ADR 0009);
- o ADR 0004 manda toda tabela de dados do usuário ter `deleted_at`, mas deixa a exclusão física como "decisão à parte".

## Decisão

- O envio usa a biblioteca `web-push`, com VAPID. O serviço `sendPushToUser` em `src/lib/push/service.ts` é o único ponto de envio: a tela de teste da #25 e o agendador da #26 o chamam.
- As chaves ficam em `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `VAPID_SUBJECT`, lidas no servidor em tempo de execução. A chave pública chega à tela como prop de um Server Component. As variáveis são opcionais: sem elas, o app funciona e a tela de ajustes avisa que as notificações não estão configuradas.
- As inscrições ficam na tabela `push_subscription`, com `endpoint` único e **exclusão física**: desativar num aparelho ou receber `404`/`410` do serviço de push apaga a linha.
- O payload é um JSON `{ title, body, url }`, e o `public/sw.js` mostra a notificação e abre o `url` (sempre um caminho do próprio app) no toque.

## Alternativas consideradas

| Alternativa                                            | Por que não                                                                                                                                               |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Implementar o Web Push à mão (RFC 8291 e JWT VAPID)    | Código de criptografia sensível, sem ganho sobre uma biblioteca madura.                                                                                   |
| Firebase Cloud Messaging com o SDK do Firebase         | Mais uma conta e um SDK no cliente; o Web Push padrão já chega ao Chrome pelo mesmo serviço.                                                              |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, como no guia do Next   | Embutida no build; a mesma imagem não serviria a ambientes com chaves diferentes.                                                                         |
| `deleted_at` na inscrição, seguindo o ADR 0004 à risca | A inscrição é dado técnico do aparelho, fora da F20; guardá-la morta só atrapalha o envio e exige índice único parcial e upsert que "ressuscita" a linha. |

## Consequências

- Todo ambiente que manda notificações precisa do par de chaves no `.env` (`make vapid-keys` gera um). Trocar o par invalida as inscrições existentes: cada aparelho precisa reativar.
- A #26 registra o resultado de cada envio no log dela a partir do `SendResult` (`sent`, `removed`, `failed`) e não fala com o `web-push` diretamente.
- O ADR 0004 continua valendo para os dados da agenda; a exclusão física fica restrita a dados técnicos como a inscrição de push.
- O `public/sw.js` passa a ter `push` e `notificationclick`, e continua sem `fetch` e sem cache (ADR 0009).
