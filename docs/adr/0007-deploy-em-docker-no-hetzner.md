# ADR 0007: Deploy em Docker no Hetzner (imagem arm64 gerada fora do servidor, atrás do Nginx Proxy Manager)

**Status:** aceito, substituído em parte pelo [ADR 0023](0023-fim-da-homologacao.md) (homologação) · **Data:** 2026-11-04 · **Origem:** issue #38

## Contexto

O `CLAUDE.md` fixa o deploy em Docker no Hetzner. A homologação (#38) é o primeiro ambiente fora da máquina local, e a produção (#9) e o deploy automático (parte 2 da #38) vão seguir o mesmo caminho. O servidor `n8n` já roda uns 30 containers de outros projetos: é arm64, tem uns 1,4 GB de RAM livres, e as portas 80 e 443 são do Nginx Proxy Manager, que emite os certificados de todos os serviços. O ADR 0002 já fixa o Postgres 18 e as migrações por `drizzle-orm` antes de o app subir, e o ADR 0003 exige `trustedProxies` ou equivalente e cookies `Secure` atrás do proxy.

## Decisão

- **Imagem:** gerada fora do servidor, com `docker buildx` para `linux/arm64`. O `next build` roda na plataforma de quem gera a imagem (`FROM --platform=$BUILDPLATFORM`), e o estágio final só copia a saída `standalone`, os estáticos, as migrações e os scripts de manutenção empacotados pelo esbuild. A tag é o SHA curto do commit.
- **Entrega:** `docker save | ssh | docker load`, sem registry. Na homologação, o GitHub Actions faz isso sozinho a cada merge na `main` com o CI verde (#44), e o `make homolog-deploy` continua como caminho manual. Os dois falam com o mesmo script fixo do servidor (`deploy/homolog/server-deploy.sh`), instalado pelo `root`.
- **Usuário de deploy:** o Actions entra como `kairo-deploy`, pela porta 22, só com chave. O usuário não tem senha nem grupo `docker`; a chave tem `restrict` e comando forçado, e o `sudo` só libera o script de deploy, que aceita `deploy <tag>` e `version`. O script e o `compose.yaml` nunca vêm pelo deploy, só pelo `make homolog-install`.
- **Execução:** um `compose.yaml` por ambiente, em `/opt/kairo-<ambiente>/`, com o app na rede `npm_default` e sem porta no host, o Postgres numa rede interna e limites de memória e rotação de log em todos os containers. Os segredos ficam só no `.env` do servidor.
- **Migrações:** um container `migrate`, com a imagem nova, roda antes de trocar o app. Se ele falhar, o app anterior continua no ar.
- **Proxy:** o Nginx Proxy Manager termina o HTTPS e aplica a restrição de acesso. O app identifica o cliente pelo `X-Real-IP`, que o proxy sobrescreve.

## Alternativas consideradas

| Alternativa                               | Por que não                                                                                       |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `next build` no próprio servidor          | Pode passar de 1 GB de RAM e afetar os outros serviços do servidor.                               |
| Build com emulação QEMU para arm64        | O `next build` emulado é muito lento.                                                             |
| Registry (GHCR) desde já                  | Pede token e login no servidor, sem ganho enquanto a imagem vai direto por SSH.                   |
| Proxy próprio (Caddy) no compose do kairo | As portas 80 e 443 já são do Nginx Proxy Manager, que cuida dos certificados dos outros serviços. |
| `trustedProxies` com o IP do proxy        | O IP do `npm-app-1` na rede Docker muda se o container for recriado.                              |
| Postgres compartilhado com outros apps    | O container que existe é Postgres 16 e serve a outros projetos.                                   |

## Consequências

- Gerar a imagem exige o `docker buildx` na máquina (ou no CI).
- O `next.config.ts` só usa `output: "standalone"` com `KAIRO_STANDALONE=1`; o build local e o e2e continuam com `next start`.
- Todo ambiente novo (produção, preview) segue o mesmo compose, com outro diretório, outro nome de container e outro proxy host no Nginx Proxy Manager.
- A configuração do Nginx Proxy Manager é manual, pelo painel, e fica documentada no README.
- Script novo de manutenção que precise rodar no servidor entra na imagem empacotado pelo esbuild, porque a imagem não tem `node_modules` completo nem `tsx`.
- Quem tiver a chave de deploy pode publicar qualquer imagem `kairo:<tag>`. Na homologação, que só tem dados de teste, isso é aceito. Os outros containers da rede `npm_default` também alcançam o app direto, sem a Access List, e podem forjar o `X-Real-IP`. Os dois pontos precisam ser revistos antes da produção (#9).
