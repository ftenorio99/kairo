# SPEC-24: Layout responsivo e PWA instalável

**Issue:** #24 · **PRD:** F6 (base para F5, #25) · **Classe:** implementacao-complexa · **Tamanho:** G
**Status:** aprovada · **Atualizada em:** 2026-11-05

## Contexto

A F6 do PRD pede "telas que funcionam no celular e no computador; instalável na tela inicial do Android", e os requisitos não funcionais fixam o Chrome no Android (instalado como PWA ou não) e os navegadores de computador atuais. O PRD também pede um aviso quando não houver internet, já que o uso offline está fora do escopo. Hoje cada tela tem o seu cabeçalho com links soltos ("Tarefas", "Eventos", "Início", "Sair"), não há manifesto, ícone do app nem service worker, e o `src/proxy.ts` manda para `/login` qualquer arquivo que o Chrome busque sem sessão. O `docs/design.md` define a navegação: barra lateral no computador e barra inferior flutuante no celular, respeitando a área segura. A #25 (push) vai se apoiar no service worker desta issue.

## Objetivo

Todas as telas do app funcionam em 360 px e em 1280 px de largura, com uma navegação única entre Hoje, Semana, Tarefas e Eventos, e o Chrome no Android oferece instalar o kairo na tela inicial, abrindo-o em janela própria.

## Comportamento esperado

**Navegação** (todas as telas, menos `/login`):

| Situação                 | Resultado                                                                                                                                                                                                                    |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Itens                    | Um único `<nav aria-label="Principal">` com os links "Hoje" (`/`), "Semana" (`/semana`), "Tarefas" (`/tarefas`) e "Eventos" (`/eventos`), cada um com ícone do `lucide-react` e texto, e o botão "Sair".                     |
| Tela com menos de 768 px | O `nav` vira uma barra fixa no rodapé, com os 5 itens lado a lado, ícone em cima e texto embaixo. Ela respeita `env(safe-area-inset-bottom)`, e o conteúdo ganha um espaço embaixo para que a barra não cubra o último item. |
| Tela com 768 px ou mais  | O `nav` vira uma barra lateral fixa à esquerda, com 260 px, e o conteúdo fica à direita dela, com largura máxima de 840 px. O "Sair" fica no fim da barra.                                                                   |
| Página atual             | O link da página tem `aria-current="page"` e o destaque da cor primária. Em `/?dia=…`, o ativo é "Hoje"; em `/semana?dia=…`, "Semana".                                                                                       |
| Cabeçalhos das telas     | O h1 de cada tela continua ("kairo" na visão do dia e na da semana, "Tarefas", "Eventos"), mas os links "Tarefas", "Eventos", "Início" e o botão "Sair" saem dos cabeçalhos, porque estão no `nav`.                          |
| `/login`                 | Sem `nav`. O formulário fica centralizado e ocupa a largura da tela no celular, até 24 rem no computador.                                                                                                                    |

**Telas responsivas:**

| Situação                                         | Resultado                                                                                                                    |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| Qualquer tela em 360 px ou em 1280 px            | Nada passa da largura da tela: sem rolagem horizontal em `/login`, `/`, `/semana`, `/tarefas` e `/eventos`, com e sem itens. |
| Formulários de tarefa, evento e lista no celular | Os campos ocupam a largura disponível e os botões quebram linha quando não cabem, sem cortar texto.                          |
| Alvos de toque no celular                        | Cada item do `nav` tem pelo menos 44 × 44 px.                                                                                |
| Tema do navegador                                | A barra do navegador e a janela instalada usam a cor de tema `#2563EB`.                                                      |

**Instalação (PWA):**

| Situação                                  | Resultado                                                                                                                                                                                                                                                                                                                       |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chrome no Android, na homologação (HTTPS) | O menu do Chrome mostra "Instalar app" (ou "Adicionar à tela inicial" com a opção de instalar). Instalado, o ícone do kairo aparece na tela inicial, e o app abre em `/`, em janela própria (`standalone`), sem a barra de endereço.                                                                                            |
| Manifesto                                 | `GET /manifest.webmanifest` devolve `200` sem sessão, com `name` "kairo", `short_name` "kairo", `description`, `lang` "pt-BR", `start_url` "/", `scope` "/", `display` "standalone", `background_color` "#faf8ff", `theme_color` "#2563EB" e os ícones de 192 e 512 px (`purpose: "any"`) e de 512 px `purpose: "maskable"`.    |
| Link do manifesto                         | Toda página tem `<link rel="manifest" href="/manifest.webmanifest" crossorigin="use-credentials">`, para o Chrome mandar as credenciais da Access List da homologação ao buscá-lo (ADR 0009).                                                                                                                                   |
| Ícones                                    | `/icons/icon-192.png`, `/icons/icon-512.png` e `/icons/icon-maskable-512.png` devolvem `200` sem sessão, como `image/png`, nos tamanhos dos nomes. O desenho é um "k" minúsculo branco sobre o azul `#2563EB`; no maskable, a letra fica dentro do círculo central de 80% (zona segura).                                        |
| Service worker                            | Toda página registra `/sw.js` com escopo `/`. `GET /sw.js` devolve `200` sem sessão, como JavaScript, com `Cache-Control: no-cache, no-store, must-revalidate`. Ele não intercepta requisições nem guarda nada em cache. Num navegador sem `serviceWorker`, ou se o registro falhar, a página funciona igual, sem erro na tela. |

**Sem internet:**

| Situação                                    | Resultado                                                                                                                                          |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| O navegador fica offline (evento `offline`) | Aparece no topo da tela, em todas as páginas, um aviso `role="status"`: "Sem conexão com a internet. As mudanças não serão salvas até ela voltar." |
| A conexão volta (evento `online`)           | O aviso some.                                                                                                                                      |
| A página abre já offline                    | Como o service worker não guarda páginas, o Chrome mostra a própria tela de erro de rede. É o comportamento esperado (uso offline fora do escopo). |

## Critérios de aceite

| ID   | Critério                                                                                                                                                                                                                                                                                          | Verificação                                                                       |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| CA1  | O `nav` "Principal" tem os links "Hoje", "Semana", "Tarefas" e "Eventos", com os `href` da tabela, e o botão "Sair". O link da página atual, e só ele, tem `aria-current="page"`, inclusive com `?dia=`.                                                                                          | unitário (`app-nav.test.tsx`)                                                     |
| CA2  | `/`, `/semana`, `/tarefas` e `/eventos` mostram o `nav`; `/login` não. Os cabeçalhos das telas não têm mais os links "Tarefas", "Eventos" e "Início" nem o botão "Sair", e o h1 de cada tela continua o mesmo.                                                                                    | unitário (páginas) + e2e                                                          |
| CA3  | Em 360 × 740, o `nav` fica no rodapé da tela, cada item tem pelo menos 44 × 44 px, e o último item da lista de tarefas fica visível acima da barra depois de rolar até o fim. Em 1280 × 800, o `nav` fica à esquerda, com 260 px de largura, e o conteúdo começa depois dele.                     | e2e (`e2e/responsive.spec.ts`)                                                    |
| CA4  | Em 360 × 740 e em 1280 × 800, `/login` (sem sessão), `/`, `/semana`, `/tarefas` e `/eventos`, com pelo menos uma tarefa e um evento criados, não têm rolagem horizontal (`scrollWidth <= clientWidth` do documento).                                                                              | e2e                                                                               |
| CA5  | `public/manifest.webmanifest` é um JSON com os campos e os valores da tabela "Instalação", e cada ícone citado existe em `public/` com o tamanho declarado em `sizes` (lido do cabeçalho do PNG).                                                                                                 | unitário (`src/app/pwa.test.ts`)                                                  |
| CA6  | O matcher do proxy deixa de fora `/manifest.webmanifest`, `/sw.js` e `/icons/<arquivo>`, e continua cobrindo `/`, `/login`, `/api/tarefas`, `/iconsx` e `/sw.json`.                                                                                                                               | unitário (`src/proxy.test.ts`)                                                    |
| CA7  | Sem sessão, `GET /manifest.webmanifest`, `GET /sw.js` e `GET` de cada ícone devolvem `200`, sem redirecionar para `/login`, com o tipo certo, e o `/sw.js` vem com `Cache-Control: no-cache, no-store, must-revalidate`.                                                                          | e2e                                                                               |
| CA8  | Toda página tem o `<link rel="manifest">` com `crossorigin="use-credentials"` e a `<meta name="theme-color" content="#2563EB">`, e a `meta viewport` tem `viewport-fit=cover`. Depois de carregar `/`, `navigator.serviceWorker.ready` resolve com um registro de escopo `/` e o script `/sw.js`. | e2e                                                                               |
| CA9  | O `ServiceWorkerRegistration` não chama `register` quando `navigator.serviceWorker` não existe, e um `register` que rejeita não lança nem mostra nada na tela.                                                                                                                                    | unitário                                                                          |
| CA10 | Com `context.setOffline(true)`, o aviso "Sem conexão com a internet. As mudanças não serão salvas até ela voltar." aparece com `role="status"`; com `setOffline(false)`, ele some.                                                                                                                | unitário (`offline-notice.test.tsx`, com os eventos disparados no `window`) + e2e |
| CA11 | No Chrome do Android, na homologação: o Chrome oferece instalar o app, o ícone aparece na tela inicial, e o app abre em `/` sem barra de endereço. No DevTools do Chrome no computador, a aba Application → Manifest não mostra erros de instalação.                                              | manual (homologação, depois do deploy do merge)                                   |
| CA12 | `make lint`, `make test`, `make e2e` e os checks do CI ficam verdes.                                                                                                                                                                                                                              | manual (checks do PR)                                                             |

## Fora de escopo

- **Push e lembretes:** F5, #25 e #26. Aqui o service worker não tem `push` nem `notificationclick`.
- **Uso offline e cache:** o service worker não guarda páginas, dados nem estáticos (PRD, "Fora de escopo").
- **Botão próprio de instalar** (`beforeinstallprompt`): a instalação é pelo menu do Chrome.
- **iPhone e Safari:** fora do MVP pelo PRD. Não há `apple-touch-icon` nem teste no iOS.
- **Barra lateral recolhível para 68 px, painel de detalhes à direita e folha deslizante no celular** do `docs/design.md`: ficam para quando o design system for aplicado às telas.
- **Aplicar os tokens do design system** (cores, IBM Plex Sans, cartões) às telas: só a cor primária entra, no destaque do `nav` e no tema.
- **Modo escuro:** F16.
- **Visão em grade de 7 colunas** da semana no computador: a semana continua uma lista de dias (SPEC-17).

## Desenho técnico

**Arquivos e módulos:**

- `src/app/(app)/`: grupo de rotas, sem mudar URLs. Recebem `git mv` para dentro dele o `page.tsx` e o `page.test.tsx` da raiz e as pastas `semana/`, `tarefas/` e `eventos/`. A pasta `src/app/agenda/` (componentes compartilhados) e o `src/app/login/` ficam onde estão.
- `src/app/(app)/layout.tsx`: Server Component que envolve as telas logadas.
  - Renderiza o `AppNav` e um contêiner do conteúdo com `md:pl-[260px]`.
  - No celular, o contêiner tem um espaço embaixo igual à altura da barra mais `env(safe-area-inset-bottom)`.
  - O `<main>` continua em cada página, que troca o `max-w-2xl` pelo `max-w-[840px]`.
- `src/components/app-nav.tsx`: Client Component, por causa do `usePathname()` que decide o link ativo.
  - Os itens vêm de uma constante `NAV_ITEMS` (rótulo, `href` e ícone), num módulo sem `"use client"` (lição da #16): `src/components/app-nav-items.ts`.
  - Ícones do `lucide-react`: `Sun` (Hoje), `CalendarDays` (Semana), `ListChecks` (Tarefas) e `CalendarClock` (Eventos).
  - O "Sair" reaproveita o `SignOutButton`, que ganha uma prop `className` para o estilo de item do `nav`.
- `src/app/agenda/app-header.tsx`: fica só com o h1 "kairo". Os cabeçalhos de `tarefas/page.tsx` e `eventos/page.tsx` perdem o link "Início" e o `SignOutButton`.
- `src/app/login/page.tsx` e `login-form.tsx`: só os ajustes de largura do CA4, se precisar.
- `src/app/layout.tsx` (raiz):
  - `export const viewport: Viewport = { themeColor: "#2563EB", viewportFit: "cover" }`;
  - `<head>` com `<link rel="manifest" href="/manifest.webmanifest" crossOrigin="use-credentials" />`;
  - `<OfflineNotice />` e `<ServiceWorkerRegistration />` dentro do `<body>`, antes do `children`.
- `src/components/offline-notice.tsx`: Client Component. Lê `navigator.onLine` com `useSyncExternalStore`, assinando os eventos `online` e `offline` do `window`. No servidor, o valor é "online", para o aviso não aparecer no HTML.
- `src/components/service-worker-registration.tsx`: Client Component sem saída visual. Num `useEffect`, se `"serviceWorker" in navigator`, chama `navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" })`. A falha vai para `console.warn`: é código do navegador, fora do `logError` do servidor (ADR 0008).
- `public/manifest.webmanifest`: o manifesto da tabela "Instalação".
- `public/sw.js`: handlers de `install` (`self.skipWaiting()`) e `activate` (`self.clients.claim()`), sem `fetch`. Um comentário explica que a #25 acrescenta o push e que o cache fica de fora (ADR 0009).
- `public/icons/icon.svg`: o desenho fonte do ícone. `public/icons/icon-192.png`, `icon-512.png` e `icon-maskable-512.png` são gerados a partir dele e versionados.
- `scripts/generate-icons.mjs`: gera os três PNGs com o `sharp`, a partir do `icon.svg`. Fica no `package.json` como `pnpm icons` e é rodado à mão quando o desenho mudar, não no build.
- `next.config.ts`: `headers()` com o `Cache-Control` do `/sw.js`. O `Content-Type` já sai certo pela extensão.
- `src/proxy.ts`: o matcher ganha as exceções `manifest\.webmanifest$`, `sw\.js$` e `icons/`. O comentário do matcher cita o ADR 0009.
- Testes: `src/components/app-nav.test.tsx`, `src/components/offline-notice.test.tsx`, `src/components/service-worker-registration.test.tsx`, `src/app/pwa.test.ts` e os casos novos em `src/proxy.test.ts`. O `src/app/(app)/page.test.tsx` deixa de conferir os links "Tarefas" e "Eventos", que passam para o `app-nav.test.tsx`.
- `e2e/responsive.spec.ts` e `e2e/pwa.spec.ts`: os testes de ponta a ponta dos CAs 2, 3, 4, 7, 8 e 10. Os testes atuais que clicam nos links do cabeçalho (`e2e/events.spec.ts`, linha 134) passam a usar o link do `nav`. O "Sair" de `e2e/login.spec.ts` continua achado pelo nome.

**Dados:** nenhum. Sem migração.

**Interfaces:**

- `NAV_ITEMS: ReadonlyArray<{ label: string; href: "/" | "/semana" | "/tarefas" | "/eventos"; icon: LucideIcon }>`.
- `isActive(pathname: string, href: string): boolean`: `"/"` é ativo só em `"/"`; os outros, quando `pathname === href` ou começa com `href + "/"`. Exportada do `app-nav-items.ts` e testada à parte.
- `<AppNav />`, `<OfflineNotice />` e `<ServiceWorkerRegistration />`: sem props.
- `SignOutButton({ className?: string })`.

**Decisões:**

- **Grupo de rotas `(app)` com um layout para o `nav`** — garante a navegação em toda tela logada nova, sem repetir o componente em cada página, e deixa o `/login` de fora sem condição no código. Alternativa descartada: pôr o `AppNav` em cada página (fácil de esquecer numa tela nova) ou no layout raiz, escondido por `usePathname` no `/login` (acopla o layout raiz à rota de login).
- **Um único `nav`, mudado pelo CSS entre barra inferior e barra lateral no breakpoint `md` (768 px)** — um só conjunto de links na árvore de acessibilidade, sem duplicar nomes para os testes e os leitores de tela. Alternativa descartada: dois componentes, um por tamanho, escondidos por CSS.
- **Manifesto estático com link manual e `crossorigin="use-credentials"`** — ADR 0009: o link que o Next gera não leva o atributo fora da Vercel, e o manifesto falharia com `401` atrás da Access List. Alternativa descartada: `src/app/manifest.ts`.
- **Service worker mínimo agora, sem cache** — ADR 0009. Alternativa descartada: deixar o service worker para a #25, o que obrigaria a mexer de novo no proxy e nos cabeçalhos.
- **Aviso sem internet com os eventos `online`/`offline`** — basta para o requisito do PRD. Alternativa descartada: `experimental.useOffline` do Next, experimental e com efeito nas navegações e nas Server Actions.
- **Ícones PNG versionados, gerados por script com `sharp`** — o `sharp` já está no lockfile como dependência do Next e entra como `devDependency` na mesma versão (0.35.5); o build não depende dele. Alternativa descartada: gerar os ícones a cada requisição com `ImageResponse` (`next/og`), que poria código de servidor numa rota que o proxy precisa liberar.
- **O aviso sem internet entra nesta issue** — o PRD o cita como a contrapartida do "sem offline", e ele é pequeno. Se você preferir, ele sai para uma issue própria, e os CAs 10 e o `OfflineNotice` saem desta spec.

**Fontes da documentação:**

- Next.js 16.4.3 — doc local: `node_modules/next/dist/docs/01-app/02-guides/progressive-web-apps.md` (manifesto, service worker, cabeçalhos do `/sw.js`), `03-api-reference/03-file-conventions/01-metadata/manifest.md`, `03-api-reference/04-functions/generate-viewport.md` (`themeColor`, `viewportFit`) e `03-api-reference/04-functions/use-offline.md`. O link do manifesto sem `crossOrigin` fora da Vercel foi conferido no código instalado: `node_modules/next/dist/lib/metadata/metadata-elements.js`, linha 140.
- Next.js 16.4.3 — doc local: `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route-groups.md` (grupo de rotas `(pasta)`, fora da URL, para dividir um layout entre parte das rotas).
- Critérios de instalação do Chrome no Android (manifesto com nome, ícones de 192 e 512 px, `start_url`, `display` e HTTPS, sem exigir service worker) — não verificada.
- `sharp` 0.35.5 (versão do lockfile) — não verificada; o uso é `sharp(svg).resize(n).png().toFile(...)`.
- `lucide-react` 1.62.0 — `Sun`, `CalendarDays`, `ListChecks` e `CalendarClock` conferidos nas exportações de `node_modules/lucide-react/dist/lucide-react.d.ts`.

**ADR:** [docs/adr/0009-pwa-com-manifesto-estatico-e-service-worker-sem-cache.md](../docs/adr/0009-pwa-com-manifesto-estatico-e-service-worker-sem-cache.md) (aceito).

## Testes

- **Unitários** (`make test`):
  - `app-nav.test.tsx`: os itens e o `href` de cada um, o "Sair", e o `aria-current` com `usePathname` mockado em `/`, `/semana`, `/tarefas` e `/eventos` (CA1). `isActive` com `/`, `/semana`, `/tarefas`, `/tarefasx` (não ativo) e `/eventos/x`.
  - Páginas: o h1 de cada tela e a ausência dos links antigos no cabeçalho (CA2).
  - `pwa.test.ts`: lê `public/manifest.webmanifest` e confere os campos; para cada ícone, lê largura e altura dos bytes 16 a 23 do PNG e compara com `sizes` (CA5).
  - `proxy.test.ts`: os casos do CA6 com `unstable_doesMiddlewareMatch`.
  - `service-worker-registration.test.tsx`: sem `navigator.serviceWorker`, nada é chamado; com `register` mockado, a chamada leva `/sw.js` e `{ scope: "/", updateViaCache: "none" }`; com `register` rejeitando, não há erro na tela (CA9).
  - `offline-notice.test.tsx`: `navigator.onLine` mockado e eventos `offline` e `online` disparados no `window` (CA10).
- **Ponta a ponta** (`make e2e`):
  - `e2e/responsive.spec.ts`, com `test.use({ viewport })` para 360 × 740 e 1280 × 800: cria uma tarefa e um evento pelas telas (helpers de `e2e/helpers.ts`), visita as cinco telas e mede `scrollWidth` e `clientWidth` (CA4); confere a posição e o tamanho do `nav` com `boundingBox()` e a visibilidade do último item da lista acima da barra (CA3); navega pelos links do `nav` e confere o h1 de cada tela (CA2). O `/login` é medido num contexto sem `storageState`.
  - `e2e/pwa.spec.ts`: num contexto sem sessão, `request.get` do manifesto, do `/sw.js` e dos ícones, com `maxRedirects: 0` (CA7); logado, o atributo do link do manifesto, a `theme-color`, a `viewport` e o `navigator.serviceWorker.ready` via `page.evaluate` (CA8); `context.setOffline(true)` e `false` com o aviso (CA10).
- **Manual:** CA11, no Android, na homologação, depois do merge; o resultado vai num comentário do PR ou da issue.

## Riscos e dúvidas

- **Mover as páginas para `(app)`** mexe em muitos arquivos de uma vez. Use `git mv` num commit próprio, sem outras mudanças, para o diff do PR mostrar só renomes, e confira os imports relativos (`../agenda/...` vira `../../agenda/...`).
- **Credenciais da Access List na janela instalada:** se o Chrome instalado pedir a senha da autenticação básica de novo ao abrir, é o comportamento do navegador, não do app. Registre no PR; a produção (#9) não terá a Access List.
- **Critérios de instalação do Chrome** não foram verificados numa fonte oficial nesta spec. Se a instalação no Android não aparecer, confira primeiro a aba Application → Manifest do DevTools, que lista o motivo.
- **`playwright` e service worker:** o `setOffline` e o `serviceWorker.ready` funcionam no Chromium em `localhost`, que conta como contexto seguro. Um service worker registrado num teste pode sobreviver entre testes do mesmo contexto; os testes de `pwa.spec.ts` usam contextos novos.
- **Barra inferior e teclado no celular:** a barra fixa pode subir junto com o teclado em formulários. Se atrapalhar na verificação manual, esconda a barra enquanto um campo estiver em foco, e registre no PR.

## Histórico

- 2026-11-05: criação.
- 2026-11-05: aprovada.
