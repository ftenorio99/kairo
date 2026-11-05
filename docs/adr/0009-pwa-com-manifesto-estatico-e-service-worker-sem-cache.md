# ADR 0009: PWA com manifesto estático e service worker sem cache

**Status:** proposto · **Data:** 2026-11-05 · **Origem:** issue #24

## Contexto

A F6 do PRD pede que o kairo seja instalável na tela inicial do Chrome no Android, e a F5 (#25) vai precisar de um service worker para receber push. O PRD deixa o uso offline fora do escopo: sem internet, o app só mostra um aviso. Três restrições pesam:

- o `src/proxy.ts` redireciona para `/login` toda rota coberta pelo matcher quando não há sessão, e o Chrome busca o manifesto, os ícones e o service worker sem passar pelo login;
- a homologação fica atrás da autenticação básica da Access List do Nginx Proxy Manager (ADR 0007), e o Chrome só manda essas credenciais no pedido do manifesto quando o link tem `crossorigin="use-credentials"`. O Next 16.4 só põe esse atributo no link que ele gera em preview da Vercel (`VERCEL_ENV === "preview"`);
- um service worker que guarda páginas em cache pode mostrar dados velhos, o que o PRD não quer.

## Decisão

- O manifesto é um arquivo estático, `public/manifest.webmanifest`, e o link para ele é escrito à mão no `<head>` do layout raiz, com `crossOrigin="use-credentials"`. Os ícones são PNGs estáticos em `public/icons/`.
- O service worker é `public/sw.js`, com escopo `/` e registrado por um Client Component no layout raiz. Ele não tem handler de `fetch` e não guarda nada em cache: as requisições vão sempre à rede. A #25 acrescenta a ele os handlers de `push` e `notificationclick`.
- O `/manifest.webmanifest`, o `/sw.js` e o `/icons/` ficam fora do matcher do proxy. São arquivos públicos, sem dado do usuário.
- O `/sw.js` é servido com `Cache-Control: no-cache, no-store, must-revalidate`, para que uma versão nova chegue no próximo carregamento.

## Alternativas consideradas

| Alternativa                                                 | Por que não                                                                                                                                                                            |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/manifest.ts` (convenção de metadados do Next)      | O link gerado não leva `crossorigin="use-credentials"` fora da Vercel, e o manifesto falharia com `401` na homologação.                                                                |
| Serwist ou outra biblioteca de service worker               | Serve para cache offline, que está fora do escopo. Seria uma dependência e um passo de build a mais para um arquivo de poucas linhas.                                                  |
| Service worker só na #25                                    | O Chrome atual instala sem service worker, mas o arquivo, a exclusão no proxy e o cabeçalho de cache mexem nos mesmos lugares que a instalação. Fazer agora deixa a #25 só com o push. |
| `experimental.useOffline` do Next para o aviso sem internet | É experimental e muda o comportamento das navegações e das Server Actions (refaz as que falharam). O aviso só precisa dos eventos `online` e `offline` do navegador.                   |

## Consequências

- Todo arquivo público novo que o navegador busca sem sessão (como o ícone de notificação da #25) entra em `public/icons/` ou ganha a sua exceção no matcher, com teste no `src/proxy.test.ts`.
- O manifesto não passa pela checagem de tipos do `MetadataRoute.Manifest`: um campo errado só aparece no teste que lê o JSON e no DevTools.
- Uso offline continua impossível por desenho. Adotá-lo depois exige rever este ADR e o PRD.
