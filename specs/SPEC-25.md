# SPEC-25: Inscrição de push e envio de notificação

**Issue:** #25 · **PRD:** F5 (item 11 do fatiamento, M4) · **Classe:** implementacao-complexa · **Tamanho:** G
**Status:** aprovada · **Atualizada em:** 2026-11-06

## Contexto

A F5 do PRD pede "notificação no celular e no navegador no horário do lembrete de um evento ou tarefa", e os requisitos não funcionais fixam o Chrome no Android (instalado como PWA ou não) e os navegadores de computador atuais. A #24 entregou o service worker (`public/sw.js`), sem `push` nem `notificationclick` (ADR 0009). Esta issue é a metade "canal" da F5: inscrever cada aparelho e conseguir mandar uma notificação para todos eles. O agendamento dos lembretes e o log de envio são a #26, que vai chamar o envio daqui; os vários lembretes por item são a #27.

## Objetivo

O usuário ativa as notificações em cada aparelho numa tela de ajustes, e o servidor consegue mandar uma notificação que aparece em todos os aparelhos inscritos, conferida por um botão de notificação de teste.

## Comportamento esperado

Uma tela nova, **Ajustes** (`/ajustes`), entra na navegação principal, entre "Eventos" e "Sair", com a seção **Notificações**. O que a seção mostra depende do aparelho e do servidor:

| Situação                                                               | O que a seção mostra                                                                                                             |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Navegador sem `serviceWorker`, `PushManager` ou `Notification`         | "Este navegador não recebe notificações." Sem botões.                                                                            |
| Servidor sem as chaves VAPID (variáveis vazias ou ausentes)            | "As notificações não estão configuradas neste servidor." Sem botões.                                                             |
| Permissão do navegador negada (`Notification.permission === "denied"`) | "As notificações estão bloqueadas neste navegador. Libere nas configurações do site e recarregue a página." Sem botão de ativar. |
| Aparelho sem inscrição                                                 | "As notificações estão desativadas neste aparelho." e o botão **Ativar notificações neste aparelho**.                            |
| Aparelho inscrito                                                      | "As notificações estão ativas neste aparelho." e os botões **Enviar notificação de teste** e **Desativar neste aparelho**.       |

Em todos os casos com chaves configuradas, a seção mostra também "Aparelhos com notificações ativas: N", contando as inscrições do usuário no servidor.

Passos e casos:

1. **Ativar:** o botão pede a permissão do navegador. Concedida, o app cria a inscrição de push com a chave pública VAPID do servidor e a grava no servidor. A seção passa para "ativas neste aparelho" e o contador sobe 1. Se o usuário fechar ou negar o pedido, a seção mostra o estado de permissão negada ou continua desativada, sem gravar nada.
2. **Enviar notificação de teste:** o servidor manda para **todas** as inscrições do usuário (celular e computador) a notificação de título "kairo" e texto "Notificação de teste: as notificações estão funcionando neste aparelho.", com o ícone `/icons/icon-192.png`. A seção mostra "Enviada para N aparelho(s)." Se alguma inscrição foi removida por estar expirada, acrescenta "M aparelho(s) sem inscrição válida foram removidos." Se nenhum envio der certo, mostra "Não foi possível enviar a notificação. Tente de novo." O botão fica desabilitado enquanto o envio corre.
3. **Tocar na notificação:** fecha a notificação e leva o usuário ao app: foca uma aba ou janela do kairo já aberta e a navega para `/`, ou abre uma nova em `/`.
4. **Desativar:** cancela a inscrição no navegador e a apaga no servidor. A seção volta para "desativadas neste aparelho" e o contador desce 1. As inscrições dos outros aparelhos continuam.
5. **Abrir a tela com uma inscrição que o servidor não tem** (por exemplo, apagada por expirar): o app grava de novo a inscrição atual do navegador, sem pedir nada ao usuário.
6. **Inscrição antiga com outra chave pública** (as chaves VAPID do servidor mudaram): ao abrir a tela, o app cancela a inscrição antiga e mostra "desativadas neste aparelho", para o usuário ativar de novo com a chave nova.
7. **Resposta `404` ou `410` do serviço de push** num envio: a inscrição é apagada do servidor e não conta como enviada. Outra falha (rede, `5xx`, `403`) mantém a inscrição, conta como falha e é gravada no log de erros (ADR 0008), sem o endpoint completo.

## Critérios de aceite

| ID   | Critério                                                                                                                                                                                                                                                                                                                                                                                                                     | Verificação                                                                   |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| CA1  | A tabela `push_subscription` existe por migração gerada pelo `make db-generate`, com `id`, `user_id` (FK para `user`, `on delete cascade`), `endpoint` único, `p256dh`, `auth`, `user_agent` (opcional), `created_at` e `updated_at`.                                                                                                                                                                                        | unitário (`src/db/migrations.db.test.ts` ou teste do serviço)                 |
| CA2  | `savePushSubscription` grava uma inscrição nova e, com um `endpoint` já existente, atualiza as chaves, o `user_id` e o `updated_at` sem duplicar a linha. Entrada inválida (endpoint que não é `https:`, `p256dh` ou `auth` vazios) devolve `{ ok: false, errors }` sem gravar.                                                                                                                                              | unitário (serviço `*.db.test.ts` e action com sessão mockada)                 |
| CA3  | `deletePushSubscription` apaga só a inscrição do `endpoint` pedido e só se ela for do usuário da sessão; `countPushSubscriptions` conta as do usuário.                                                                                                                                                                                                                                                                       | unitário (`*.db.test.ts`)                                                     |
| CA4  | `sendPushToUser(userId, payload)` manda o payload JSON (`title`, `body`, `url`) para cada inscrição do usuário com o `web-push`, `TTL` de 60 s e `urgency` "high", e devolve `{ sent, removed, failed }`. Inscrições com `404` ou `410` são apagadas e contam em `removed`; outras falhas contam em `failed`, mantêm a inscrição e geram uma linha no log com o evento `push.error`, o `statusCode` e só o host do endpoint. | unitário (com o `web-push` mockado)                                           |
| CA5  | Sem `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` ou `VAPID_SUBJECT`, `getVapidConfig()` devolve `null`, a tela mostra "As notificações não estão configuradas neste servidor." e `sendTestNotification` devolve erro sem chamar o `web-push`. O `pnpm build` passa sem as variáveis.                                                                                                                                              | unitário + e2e                                                                |
| CA6  | Toda Server Action nova chama `requireSession()` antes de tudo (ADR 0003); sem sessão, nenhuma grava, apaga ou envia.                                                                                                                                                                                                                                                                                                        | unitário (action com sessão mockada ausente)                                  |
| CA7  | O `public/sw.js` ganha o handler de `push`, que mostra a notificação com o `title`, o `body`, o ícone `/icons/icon-192.png` e o `url` em `data` (com `url` que não começa com `/` trocado por `/`), e o de `notificationclick`, que fecha a notificação e foca um cliente do kairo navegando para o `url` ou abre uma janela nova nele. Continua sem handler de `fetch` e sem cache (ADR 0009).                              | unitário (carrega o `sw.js` com um `self` falso)                              |
| CA8  | A navegação principal ganha o item "Ajustes" (`/ajustes`, ícone de engrenagem), entre "Eventos" e "Sair", no celular e no computador, com alvo de toque de pelo menos 44 × 44 px na barra inferior a 360 px de largura.                                                                                                                                                                                                      | unitário (`src/components/app-nav.test.tsx`) + e2e (`e2e/responsive.spec.ts`) |
| CA9  | Com as chaves configuradas e o `PushManager` simulado no navegador, o fluxo da tela funciona: "Ativar" grava a inscrição e mostra "ativas neste aparelho" com o contador em 1; recarregar mantém o estado; "Desativar" volta para "desativadas" com o contador em 0. Com a permissão negada, a tela mostra a mensagem de bloqueio e nenhum botão de ativar.                                                                  | e2e (`e2e/push.spec.ts`)                                                      |
| CA10 | Sem sessão, `GET /ajustes` redireciona para `/login`.                                                                                                                                                                                                                                                                                                                                                                        | e2e                                                                           |
| CA11 | `.env.example` ganha `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `VAPID_SUBJECT` sem valores reais e com o comando para gerar o par (`make vapid-keys`); o `deploy/homolog/compose.yaml` repassa as três ao app sem torná-las obrigatórias; o `README.md` explica como gerar as chaves e configurá-las na homologação. Nenhuma chave real entra no repositório.                                                                | manual (revisão do diff)                                                      |
| CA12 | No Chrome do Android (PWA instalado) e num navegador de computador, ambos na homologação: ativar nos dois, tocar em "Enviar notificação de teste" num deles e ver a notificação chegar nos dois em menos de 1 minuto; tocar na notificação abre o kairo em `/`.                                                                                                                                                              | manual                                                                        |

## Fora de escopo

- **Lembretes e agendamento:** campos de lembrete em eventos e tarefas, o agendador e o log de envio (horário previsto, enviado, resultado) são da #26. Aqui o único envio disparado pela tela é o de teste.
- **Vários lembretes por item:** #27.
- **Lista de aparelhos com nome e remoção remota:** a tela só mostra o contador; desativar vale para o aparelho atual.
- **Evento `pushsubscriptionchange` no service worker:** o passo 5 (regravar ao abrir a tela) cobre o caso comum. Se a #26 mostrar perda de inscrições, ele entra lá.
- **iPhone e Safari:** fora do MVP pelo PRD.
- **Outras opções na tela de ajustes** (tema, tokens de API): ficam para as issues delas (F16, item 18), que vão acrescentar seções à mesma tela.
- **Ícone `badge` monocromático da barra de status do Android:** o Chrome usa um ícone genérico sem ele; se incomodar no uso, vira issue de estilo.

## Desenho técnico

**Arquivos e módulos:**

- `package.json`: dependência `web-push` (3.6.7) e, em `devDependencies`, `@types/web-push`.
- `src/db/push-schema.ts` (novo) e `src/db/schema.ts` (exporta): tabela `push_subscription`. Migração nova em `drizzle/` via `make db-generate`.
- `src/lib/push/` (novo):
  - `config.ts`: `getVapidConfig(): { publicKey, privateKey, subject } | null`, lendo `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `VAPID_SUBJECT` em tempo de execução. Nada de `NEXT_PUBLIC_`: a imagem é gerada fora do servidor (ADR 0007), e uma variável pública seria embutida no build.
  - `schema.ts`: schema zod da inscrição (`endpoint` URL `https:`, `keys.p256dh` e `keys.auth` strings não vazias, `userAgent` opcional com até 300 caracteres) e do payload (`title`, `body`, `url` começando com `/`).
  - `service.ts`: `savePushSubscription(userId, input)` (upsert por `endpoint`), `deletePushSubscription(userId, endpoint)`, `countPushSubscriptions(userId)`, `hasPushSubscription(userId, endpoint)` e `sendPushToUser(userId, payload)`. O `sendPushToUser` recebe o envio do `web-push` por um parâmetro opcional (padrão: o `sendNotification` real com os `vapidDetails` de `getVapidConfig()`), para o teste não precisar de mock de módulo, e manda para as inscrições em paralelo (`Promise.allSettled`).
  - `types.ts`: `PushPayload`, `SendResult = { sent: number; removed: number; failed: number }`.
- `src/app/actions/push.ts` (novo): `savePushSubscriptionAction`, `deletePushSubscriptionAction`, `sendTestNotification` e `getPushStatus` (devolve `{ configured, publicKey, count, subscribed }` para um `endpoint` opcional). Seguem o ADR 0004: `requireSession()`, zod, serviço e `{ ok, data | errors }`. Sem `refresh()`: a tela atualiza o próprio estado com o resultado.
- `src/app/(app)/ajustes/page.tsx` (novo): Server Component que lê `getVapidConfig()` e o contador e passa a chave pública e o contador ao componente cliente.
- `src/app/(app)/ajustes/push-settings.tsx` (novo): Client Component da seção Notificações, com os estados da tabela de comportamento. Converte a chave pública base64url para `Uint8Array` (como no guia de PWA do Next) e compara com `subscription.options.applicationServerKey` para o passo 6.
- `src/components/app-nav-items.ts` e `src/components/app-nav.tsx`: item "Ajustes" (`Settings` do `lucide-react`); a barra inferior passa de `grid-cols-5` para `grid-cols-6`. `NavHref` ganha `"/ajustes"`.
- `public/sw.js`: handlers de `push` e `notificationclick`; o comentário do topo deixa de dizer que a #25 vai acrescentá-los.
- `Makefile`: alvo `vapid-keys`, que roda `pnpm exec web-push generate-vapid-keys` e só imprime o par (não grava em arquivo).
- `.env.example`, `deploy/homolog/compose.yaml` (no `x-app-env`, `VAPID_*: ${VAPID_*:-}`) e `README.md` (seção "Notificações"): CA11.
- `playwright.config.ts`: gera um par VAPID novo a cada execução com `webPush.generateVAPIDKeys()` e o passa no `env` do `webServer`, com `VAPID_SUBJECT=mailto:e2e@kairo.invalid`. Nenhuma chave fica no repositório nem no CI.

**Dados:**

```
push_subscription
  id          text  pk (crypto.randomUUID)
  user_id     text  not null → user.id on delete cascade
  endpoint    text  not null, unique
  p256dh      text  not null
  auth        text  not null
  user_agent  text  null
  created_at  timestamptz not null default now()
  updated_at  timestamptz not null default now()
  index push_subscription_user_id_idx (user_id)
```

**Interfaces:**

- `sendPushToUser(userId: string, payload: PushPayload, send?: SendFn): Promise<SendResult>`: a #26 vai chamar esta função e registrar o resultado no log de envio dela.
- Payload do push (JSON): `{ "title": string, "body": string, "url": string }`.
- Server Actions: `savePushSubscriptionAction({ endpoint, keys: { p256dh, auth }, userAgent? })`, `deletePushSubscriptionAction({ endpoint })`, `sendTestNotification()` → `ActionResult<SendResult>`, `getPushStatus({ endpoint? })`.

**Decisões:**

- **Biblioteca `web-push`** — implementa o protocolo Web Push, a criptografia do payload e a assinatura VAPID, e é a que o guia de PWA do Next usa. Alternativa descartada: implementar a criptografia (RFC 8291) e o JWT VAPID à mão, código sensível sem ganho.
- **Chaves VAPID em variáveis de ambiente lidas no servidor em tempo de execução, com a pública passada à tela como prop** — a imagem é gerada fora do servidor (ADR 0007), e `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, como no guia do Next, seria embutida no build e igual em todos os ambientes. Alternativa descartada: `NEXT_PUBLIC_`.
- **Chaves opcionais, com a tela avisando quando faltam** — o deploy da homologação não quebra enquanto o `.env` do servidor não tiver as chaves, e o `pnpm build` passa sem elas. Alternativa descartada: `:?` no `compose.yaml`, que pararia o próximo deploy automático (#44) até o servidor ser configurado.
- **Exclusão física da inscrição, sem `deleted_at`** — a inscrição é um dado técnico do aparelho, não da agenda: não aparece na F20 nem precisa do "alterados desde", e uma inscrição morta guardada só atrapalha o envio. O ADR 0004 deixa a exclusão física como "decisão à parte", tomada aqui e registrada no ADR 0010. Alternativa descartada: `deleted_at`, que obrigaria um índice único parcial no `endpoint` e a "ressuscitar" a linha no upsert.
- **Tela "Ajustes" na navegação principal** — o item 18 (tokens de API, M6) e a F16 (modo escuro) também precisam de um lugar de configuração, e a tela nasce aqui. Alternativa descartada: um botão de ativar na tela "Hoje", que some quando os lembretes ganharem mais opções.
- **Envio para todas as inscrições do usuário, em paralelo** — a F5 pede "no celular e no navegador", e o atraso máximo de 1 minuto da #26 não combina com envios em fila. Alternativa descartada: só o aparelho que pediu o teste, que não mostraria o caminho que a #26 vai usar.
- **e2e com o `PushManager` simulado por `page.addInitScript`** — o Chromium do Playwright não tem como receber push de verdade sem o serviço do Google, e o envio real fica no CA12 manual. Alternativa descartada: e2e com push real, instável e dependente de rede externa no CI.

**Fontes da documentação:**

- web-push 3.6.7 — Context7 `/web-push-libs/web-push` (v3.6.7): `setVapidDetails`, `sendNotification` com `TTL` e `urgency`, `WebPushError.statusCode` 404/410 para inscrição expirada, `generateVAPIDKeys`.
- Next.js 16.4.3 — doc local: `node_modules/next/dist/docs/01-app/02-guides/progressive-web-apps.md` (seção "Implementing Web Push Notifications": Server Actions de inscrição, `urlBase64ToUint8Array`, `pushManager.subscribe` com `userVisibleOnly`).
- Push API e Notifications API do service worker (`push`, `notificationclick`, `clients.matchAll`, `clients.openWindow`) — não verificada nesta spec; conhecimento do modelo.

**ADR:** [docs/adr/0010-web-push-com-vapid.md](../docs/adr/0010-web-push-com-vapid.md) (aceito).

## Testes

- `src/lib/push/schema.test.ts` (unit): inscrição válida e inválida (endpoint `http:`, chaves vazias, `userAgent` longo); payload com `url` sem `/` inicial é recusado. (CA2)
- `src/lib/push/config.test.ts` (unit): `null` com qualquer uma das três variáveis ausente ou vazia; objeto com as três. (CA5)
- `src/lib/push/service.db.test.ts` (banco de teste): upsert por `endpoint` sem duplicar, troca de `user_id` e chaves, apagar só a do usuário, contar. `sendPushToUser` com `send` falso: todos com sucesso; um `410` e um `404` apagam e contam em `removed`; um `500` mantém, conta em `failed` e grava `push.error` sem o endpoint completo; payload, `TTL` e `urgency` passados ao `send`. (CA1–CA4)
- `src/app/actions/push.test.ts` (unit, sessão mockada): sem sessão, todas lançam antes de chamar o serviço; `sendTestNotification` sem chaves devolve erro e não chama o envio. (CA5, CA6)
- `public/sw.test.ts` ou `src/app/sw.test.ts` (unit, node): carrega `public/sw.js` com `vm` e um `self` falso; o `push` chama `showNotification` com título, texto, ícone e `data.url`, e troca `url` inválido por `/`; o `notificationclick` foca e navega um cliente existente ou abre uma janela nova; não há listener de `fetch`. (CA7)
- `src/components/app-nav.test.tsx` (unit): o item "Ajustes" aparece entre "Eventos" e "Sair" e fica ativo em `/ajustes`. (CA8)
- `e2e/push.spec.ts`: com `addInitScript` simulando `Notification.requestPermission`, `Notification.permission` e `PushManager.prototype.subscribe`/`getSubscription`, cobre ativar, recarregar, desativar e o estado de permissão negada; sem sessão, `/ajustes` redireciona. (CA9, CA10)
- `e2e/responsive.spec.ts`: o item "Ajustes" na barra inferior a 360 px com alvo de 44 × 44 px. (CA8)
- Comandos: `make test`, `make lint`, `make e2e`. O CA11 e o CA12 são conferidos à mão.

## Riscos e dúvidas

- **Configuração da homologação:** depois do merge, o usuário precisa gerar o par com `make vapid-keys`, pôr as três variáveis no `.env` do servidor e rodar `make homolog-install` (o `compose.yaml` só chega por ele, ADR 0007). Até lá, a tela mostra "não configuradas" e o CA12 não tem como ser feito.
- **Access List da homologação:** o service worker busca só o próprio `sw.js` e os ícones, que já estão fora do proxy (ADR 0009); o envio do push vai do servidor para o serviço do Google, sem passar pelo Nginx. Não se espera problema, mas o CA12 é o que confirma.
- **Simulação do `PushManager` no e2e:** se o `addInitScript` não conseguir substituir o `PushManager` antes do componente rodar, o teste pode cobrir menos do que o CA9 pede. Nesse caso, mova a conversa com o navegador para um módulo pequeno (`src/app/(app)/ajustes/push-client.ts`) e teste o componente com ele mockado no Vitest, mantendo o e2e só para a gravação no servidor.
- **Chaves trocadas no servidor:** inscrições feitas com o par antigo passam a falhar com `403` ou `410`. O passo 6 e a remoção por `410` cobrem o aparelho que abrir a tela; os outros voltam a funcionar depois de reativados.

## Histórico

- 2026-11-06: criação.
- 2026-11-06: aprovada.
