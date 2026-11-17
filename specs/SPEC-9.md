# SPEC-9: Produção com HTTPS público e backup diário

**Issue:** #9 · **PRD:** base (item 4 do fatiamento, M8) · **Classe:** implementacao-complexa · **Tamanho:** G (a triagem estimou mais de G com a imagem e o deploy; o PRD os moveu para a #38, e resta o ambiente de produção, o HTTPS público e o backup)
**Status:** aprovada · **Atualizada em:** 2026-11-17

## Contexto

O M1 a M7 estão entregues e a homologação (#38, #44, #60) roda no servidor `n8n`, atrás do Nginx Proxy Manager (ADR 0007). Esta issue coloca o kairo no ar para uso de verdade: um segundo ambiente no mesmo servidor, aberto na internet com HTTPS, e o backup diário do Postgres com retenção de 30 dias e teste de restauração, como pedem os requisitos não funcionais de segurança e de dados do PRD. A triagem (2ª rodada) adiou a issue até a primeira versão local estar completa, o que já aconteceu, e deixou duas dúvidas: o domínio e os dados do servidor. Os dados do servidor saíram da #38 (Ubuntu 24.04, Docker 29, arm64, Nginx Proxy Manager nas portas 80 e 443). O domínio continua em aberto no PRD e entra como parâmetro desta spec (veja "Decisões para você confirmar" no comentário da issue).

A produção fica fora do alcance do agente (ADR 0006 da fábrica): o agente escreve e testa o código contra o Postgres local e a homologação, e quem roda os passos em produção é você, pelo runbook de "Passos de produção".

## Objetivo

Existe um ambiente de produção do kairo, publicado por `make prod-deploy` e acessível por HTTPS público no domínio escolhido, e o Postgres de produção tem um backup diário com 30 dias de retenção e um comando que prova que o backup restaura.

## Comportamento esperado

**Acesso (produção):**

1. `http://<domínio>` redireciona para `https://`, com certificado Let's Encrypt válido e HSTS.
2. Sem Access List: `/login` abre para qualquer pessoa, e o resto do app continua atrás do login (ADR 0003). `/api/health` e `/api/v1` seguem as regras de hoje.
3. O cookie de sessão sai com `Secure` e `HttpOnly`.
4. O rate limit de login (5 por minuto) conta pelo `X-Real-IP` do Nginx Proxy Manager, como na homologação.

**Deploy de produção** (`make prod-deploy`, só da sua máquina):

| Situação                                             | O que acontece                                                                                                                                        |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Árvore com mudanças não commitadas                   | Recusa antes de gerar imagem ou abrir SSH, e diz por quê.                                                                                             |
| `HEAD` diferente de `origin/main` (após `git fetch`) | Recusa antes de gerar imagem ou abrir SSH: só o que já passou pelo PR e pelo CI vai para produção.                                                    |
| Árvore limpa e `HEAD` igual a `origin/main`          | Mostra a tag e o servidor e pergunta `Publicar <tag> em produção? [s/N]`. Qualquer resposta que não seja `s` ou `sim` aborta sem gerar imagem.        |
| Confirmado                                           | Mesmo caminho da homologação: imagem arm64, envio por SSH, migrações com a imagem nova e só então a troca do app, até o `/api/health` ficar saudável. |
| Migração falha ou app não fica saudável em 60 s      | Igual à homologação: sai com erro, o app anterior continua no ar (migração) ou o log é mostrado (saúde). A volta é manual e está no README.           |

Não existe deploy automático nem usuário de deploy para produção.

**Backup** (no servidor, script `backup.sh` instalado pelo `make prod-install`):

| Comando                  | O que faz                                                                                                                                                                                                                                                                     |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `backup.sh run`          | `pg_dump -Fc` do banco para `kairo-<AAAAMMDD-HHMMSS>.dump` no diretório de backups (permissão `700`, arquivo `600`). Grava num arquivo temporário, confere com `pg_restore --list` e só então renomeia. Depois de um backup bom, apaga os `kairo-*.dump` com mais de 30 dias. |
| `backup.sh verify [arq]` | Restaura o dump (o mais recente, sem argumento) num banco temporário do mesmo Postgres, compara com o banco vivo e remove o banco temporário.                                                                                                                                 |
| `backup.sh status`       | Imprime o dump mais recente e a idade dele. Sai com erro se não houver dump ou se o mais recente tiver mais de 26 horas.                                                                                                                                                      |

- Um timer do systemd (`kairo-prod-backup.timer`) roda `backup.sh run` todo dia às 03:30 (America/Sao_Paulo), com `Persistent=true`: se o servidor estava desligado, roda ao voltar.
- **Backup que falha não apaga nada.** A retenção só roda depois de um backup bom, e um backup que falha não deixa arquivo parcial. A falha aparece como unidade `failed` no systemd e no `status`.
- **Limite da retenção:** é por data de modificação. Um dump com 30 dias exatos fica; com mais de 30 dias é apagado.
- **Duas execuções ao mesmo tempo:** a segunda sai com erro, sem fazer nada (trava com `flock`).
- **Comparação do `verify`:** a lista de tabelas e o número de migrações aplicadas do dump restaurado têm de ser iguais aos do banco vivo. A contagem de linhas por tabela é impressa para você olhar, sem fazer parte da comparação (o banco vivo anda depois do backup).
- O backup guarda só o banco. Os segredos do `.env` não entram nele: guarde-os no seu gerenciador de senhas.

## Critérios de aceite

| ID   | Critério                                                                                                                                                                                                                                                                                                                                                                                                                            | Verificação                                                                                                                                   |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| CA1  | `docker compose -f deploy/prod/compose.yaml --env-file deploy/prod/.env.example config` é válido e mostra: nenhuma porta publicada; o app em `npm_default` e `internal`; o Postgres só em `internal`; `AUTH_IP_HEADER=x-real-ip`; `mem_limit` de 384 MiB no app e 256 MiB no Postgres; logs `json-file` com `max-size` 10m e `max-file` 3; volume e containers com nomes de produção, diferentes dos da homologação.                | manual                                                                                                                                        |
| CA2  | `make prod-deploy` com a árvore suja sai com erro antes de qualquer `docker` ou `ssh`.                                                                                                                                                                                                                                                                                                                                              | manual                                                                                                                                        |
| CA3  | `make prod-deploy` com `HEAD` diferente de `origin/main` (numa branch de feature) sai com erro antes de qualquer `docker` ou `ssh`.                                                                                                                                                                                                                                                                                                 | manual                                                                                                                                        |
| CA4  | `make prod-deploy` na `main` limpa e atualizada mostra a tag e o servidor e pergunta; respondendo `n` (ou Enter), sai sem gerar imagem e sem abrir SSH.                                                                                                                                                                                                                                                                             | manual                                                                                                                                        |
| CA5  | O script do servidor é um só para os dois ambientes, parametrizado por ambiente na instalação. Depois de `make homolog-install`, `make homolog-deploy` de um commit novo roda as migrações antes de trocar o app, termina com o app saudável (`/api/health` 200) e uma tarefa criada antes continua lá. Com uma migração quebrada de propósito (branch descartável), sai com erro e o app anterior continua no ar com a tag antiga. | manual (homologação)                                                                                                                          |
| CA6  | O script do servidor só carrega a imagem `<nome-do-ambiente>:<tag>` e só apaga imagens do próprio nome: depois de um deploy na homologação, as imagens `kairo-prod` do servidor continuam lá. Tag fora de `^[0-9a-f]{7,12}$`, comando desconhecido e imagem extra no envio são recusados como hoje.                                                                                                                                 | manual (homologação, com uma imagem `kairo-prod:teste` carregada antes; `docker rmi` dela no fim)                                             |
| CA7  | `make backup-test` sobe um Postgres 18 descartável, aplica as migrações e insere uma tarefa; `backup.sh run` gera um `kairo-<AAAAMMDD-HHMMSS>.dump` com permissão `600` num diretório `700`, e `pg_restore --list` no arquivo termina sem erro. O container descartável é removido no fim, também quando um passo falha.                                                                                                            | manual (`make backup-test`)                                                                                                                   |
| CA8  | Retenção: com dumps de teste de 29, 30 e 31 dias (`touch -d`), um `backup.sh run` bom apaga só o de 31 dias. Com o container do banco parado, `backup.sh run` sai com erro, não deixa arquivo parcial e não apaga nenhum dump.                                                                                                                                                                                                      | manual (`make backup-test`)                                                                                                                   |
| CA9  | `backup.sh verify` no dump do CA7 termina com sucesso, imprime a contagem de linhas por tabela (a tarefa inserida aparece), e o banco temporário não existe mais depois. Com o dump corrompido (bytes trocados no meio), sai com erro e o banco temporário também é removido.                                                                                                                                                       | manual (`make backup-test`)                                                                                                                   |
| CA10 | `backup.sh verify` sai com erro quando o banco vivo tem uma tabela a mais que o dump (migração aplicada depois do backup) ou número de migrações diferente, e diz qual diferença achou.                                                                                                                                                                                                                                             | manual (`make backup-test`)                                                                                                                   |
| CA11 | `backup.sh status` sai com `0` com um dump de menos de 26 h, e com erro sem nenhum dump ou com o mais recente com mais de 26 h (`touch -d`).                                                                                                                                                                                                                                                                                        | manual (`make backup-test`)                                                                                                                   |
| CA12 | Duas execuções simultâneas de `backup.sh run`: uma conclui, a outra sai com erro dizendo que já há um backup rodando, e o diretório fica só com um dump novo.                                                                                                                                                                                                                                                                       | manual (`make backup-test`)                                                                                                                   |
| CA13 | O README tem a seção "Produção" com: os comandos novos, o runbook da primeira vez (de `.env` a usuário e primeiro backup), a configuração do Nginx Proxy Manager sem Access List (certificado, Force SSL, HTTP/2, HSTS, Block Common Exploits), como voltar de versão, como restaurar um backup sobre a produção (procedimento manual, em passos) e o teste de restauração mensal. Nenhum segredo real entra no repositório.        | manual (leitura)                                                                                                                              |
| CA14 | `make lint`, `make test` e `make e2e` continuam verdes, e `pnpm build` continua sem `output: "standalone"`.                                                                                                                                                                                                                                                                                                                         | unitário / e2e                                                                                                                                |
| CA15 | Em produção, `curl -I http://<domínio>` responde `301` para `https://`; `curl -I https://<domínio>/login` responde `200` com certificado válido (sem `-k`) e cabeçalho `Strict-Transport-Security`; `/api/health` responde `200` com `{"status":"ok","database":"ok"}`; o `Set-Cookie` do login traz `Secure` e `HttpOnly`.                                                                                                         | depois do merge — depende do domínio, do DNS e do servidor de produção, fora do alcance do agente (ADR 0006). Você confere ao fim do runbook. |
| CA16 | Em produção, seis tentativas de login erradas seguidas, cada uma com um `X-Forwarded-For` diferente, terminam com a sexta respondendo `429`.                                                                                                                                                                                                                                                                                        | depois do merge — depende do servidor de produção, fora do alcance do agente (ADR 0006).                                                      |
| CA17 | Em produção, `systemctl list-timers kairo-prod-backup.timer` mostra o próximo disparo; depois do primeiro `systemctl start kairo-prod-backup.service`, `make prod-backup-status` sai com `0`, e `make prod-backup-verify` termina com sucesso (teste de restauração do PRD).                                                                                                                                                        | depois do merge — depende do servidor de produção, fora do alcance do agente (ADR 0006).                                                      |
| CA18 | Em produção, o primeiro `make prod-deploy` sobe o app saudável, `make prod-user-create EMAIL=<e-mail>` cria o usuário, o login funciona, e uma tarefa criada continua lá depois de um segundo `make prod-deploy` de outro commit.                                                                                                                                                                                                   | depois do merge — depende do servidor de produção, fora do alcance do agente (ADR 0006).                                                      |

## Fora de escopo

- Deploy automático de produção, usuário de deploy e chave SSH de produção no GitHub: o deploy de produção é sempre um gesto seu.
- Preview por PR em subdomínio e DNS curinga.
- Backup externo ao servidor (risco aceito no PRD; revisar depois do MVP) e alerta ativo de falha do backup (e-mail, push): a falha aparece no `status` e no systemd.
- Comando `make prod-logs` e abertura de issues a partir de erros da produção: o log JSON (ADR 0008) já sai no container, e `docker logs` por SSH basta por ora.
- Restauração automática sobre a produção: o `verify` prova que o dump restaura, e o procedimento sobre a produção é manual e documentado.
- Escolher ou registrar o domínio, criar o registro DNS e configurar o painel do Nginx Proxy Manager: passos seus, no runbook.
- Ajustar o `compose.yaml` da homologação para as variáveis do OpenRouter (veja "Riscos e dúvidas").
- Mudança de código do app: nenhuma tela, rota ou tabela muda.

## Desenho técnico

**Arquivos e módulos:**

- `deploy/server-deploy.sh` e `deploy/install.sh` (movidos de `deploy/homolog/`, com `git mv`): passam a servir os dois ambientes. O `install.sh` recebe o ambiente (`homolog` ou `prod`) e grava ao lado do script instalado um `env.conf` (raiz `/usr/local/lib/kairo-<ambiente>/`) com `KAIRO_ENV`, o diretório (`/opt/kairo-<ambiente>`), o nome da imagem (`kairo` na homologação, `kairo-prod` em produção) e o nome do serviço. O `server-deploy.sh` lê o `env.conf` em vez de ter `DIR`, `SELF` e `IMAGE` fixos. O caminho do script instalado na homologação (`/usr/local/lib/kairo-homolog/deploy`) e o hash que o deploy confere continuam funcionando, com o novo conteúdo.
- `deploy/homolog/compose.yaml` e `deploy/homolog/.env.example`: ficam onde estão, sem mudança.
- `deploy/prod/compose.yaml` (novo): derivado do da homologação, com `name: kairo-prod`, `container_name` de produção para o app e o banco, volume `kairo-prod-pgdata`, `image: kairo-prod:${KAIRO_TAG}`, a mesma rede `npm_default` (externa) e `internal`, os mesmos limites de memória e `logging`, `AUTH_IP_HEADER: x-real-ip`, e, além das variáveis da homologação, `OPENROUTER_API_KEY` e `OPENROUTER_MODEL` opcionais (a captura com linguagem natural, F14).
- `deploy/prod/.env.example` (novo): `POSTGRES_PASSWORD`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL=https://<domínio-de-produção>`, VAPID, OpenRouter e `KAIRO_TAG`, só com valores de exemplo. Comentário pedindo segredos novos, diferentes dos da homologação.
- `deploy/prod/backup.sh` (novo, bash): subcomandos `run`, `verify` e `status`. Parâmetros por variável de ambiente, com o padrão de produção: `BACKUP_DIR`, `DB_CONTAINER`, `DB_USER`, `DB_NAME`, `RETENTION_DAYS=30`, `MAX_AGE_HOURS=26`. O `run` usa `docker exec <container> pg_dump -U <user> -Fc <db>` para um `.tmp`, confere com `docker exec -i <container> pg_restore --list` lendo o arquivo, `mv` para o nome final, `find -mtime +30 -delete` e `flock` num arquivo de trava no diretório de backups. O `verify` cria `kairo_restore_check` no mesmo container, restaura com `pg_restore` por stdin, compara as tabelas (`information_schema.tables`) e a contagem de `drizzle.__drizzle_migrations` com as do banco vivo, imprime a contagem por tabela e remove o banco temporário num `trap`.
- `deploy/prod/kairo-prod-backup.service` e `deploy/prod/kairo-prod-backup.timer` (novos): `Type=oneshot`, `ExecStart` no `backup.sh run`; timer com `OnCalendar=*-*-* 03:30:00 America/Sao_Paulo` e `Persistent=true`. O `install.sh` os instala em `/etc/systemd/system`, roda `daemon-reload` e `enable --now` do timer, e instala o `backup.sh` em `/usr/local/lib/kairo-prod/backup.sh`.
- `scripts/deploy.sh <homolog|prod>` (renomeado de `scripts/homolog-deploy.sh`): a lógica de hoje parametrizada por ambiente (host, caminho remoto, nome da imagem). Para `prod`, acrescenta antes de tudo as recusas dos CA2 e CA3 (`git fetch origin main` e comparação de `HEAD`) e a pergunta do CA4, e envia a imagem com `docker tag kairo:<tag> kairo-prod:<tag>` antes do `docker save`. O deploy da homologação não ganha pergunta nem a exigência de `origin/main` (o workflow e o fluxo de hoje não mudam).
- `scripts/test-backup.sh` (novo): teste de integração do `backup.sh` com um Postgres 18 descartável (`docker run` numa porta aleatória do `127.0.0.1`), as migrações aplicadas por `pnpm db:migrate`, `trap` que remove o container. Cobre os CA7 a CA12 e usa nomes de container, diretório e banco de teste próprios, passados ao script pelas variáveis.
- `Makefile`: alvos `prod-install`, `prod-deploy`, `prod-user-create`, `prod-backup-status`, `prod-backup-verify` e `backup-test`; `homolog-deploy` e `homolog-install` passam a chamar os scripts novos. `PROD_HOST ?= root@n8n`, `PROD_DIR ?= /opt/kairo-prod`.
- `.github/workflows/homolog-deploy.yml`: só ajusta o caminho do script, se ele citar `scripts/homolog-deploy.sh` (o fluxo não muda).
- `README.md`: seção "Produção" (CA13) e atualização dos nomes dos arquivos movidos na seção "Homologação".
- `docs/adr/0019-producao-no-mesmo-servidor-com-backup-por-timer.md` (novo).

**Dados:** nenhuma tabela ou migração nova.

**Interfaces:**

- `make prod-install`: instala no servidor, como `root`, o script de deploy, o `compose.yaml`, o `backup.sh` e o timer de produção. Idempotente. Rode de novo quando `deploy/server-deploy.sh`, `deploy/prod/compose.yaml` ou `deploy/prod/backup.sh` mudarem.
- `make prod-deploy [PROD_HOST=root@n8n]`: o fluxo da tabela acima.
- `make prod-user-create EMAIL=<e-mail> [NAME=<nome>]`: como o `homolog-user-create`, no diretório de produção.
- `make prod-backup-status` e `make prod-backup-verify`: rodam `backup.sh status` e `backup.sh verify` no servidor por `ssh`.
- `make backup-test`: o `scripts/test-backup.sh`. Precisa do Docker local.
- `env.conf` (no servidor): `KAIRO_ENV`, `DIR`, `IMAGE_NAME`, `SERVICE`.

**Decisões:**

- **Produção como segundo ambiente no mesmo servidor, com o mesmo desenho da homologação** (compose próprio em `/opt/kairo-prod`, Nginx Proxy Manager na frente, Postgres 18 próprio, imagem arm64 gerada fora do servidor e enviada por SSH) — o ADR 0007 já decidiu isso, e o servidor é o que você tem. Alternativa descartada: proxy próprio (Caddy), porque as portas 80 e 443 já são do Nginx Proxy Manager.
- **Script de deploy compartilhado, parametrizado pelo `env.conf` da instalação** — a produção usa o mesmo caminho que já foi verificado na homologação (CA5 e CA6 provam isso lá), e os dois não divergem com o tempo. Custo: mexer no deploy da homologação, que exige um `make homolog-install` depois do merge. Alternativa descartada: copiar o script para `deploy/prod/`, que duplica uns 100 linhas e deixa o caminho de produção sem teste possível antes do merge.
- **Imagem de produção com outro nome (`kairo-prod:<tag>`)** — a limpeza "guarda as duas imagens mais recentes" de um ambiente não apaga a imagem de volta do outro, e o `docker images` mostra o que está onde. A tag continua sendo o SHA do commit. Alternativa descartada: o mesmo nome `kairo` nos dois, em que um deploy da homologação poderia apagar a imagem de volta da produção.
- **Produção só por deploy manual, de `origin/main`, com confirmação** — produção é o único ambiente com dados reais, e o ADR 0006 da fábrica a mantém fora do alcance dos agentes; a exigência de `origin/main` garante que só código revisado e com CI verde vai para lá. Alternativa descartada: workflow do GitHub Actions como na homologação, que guardaria no GitHub uma chave com acesso à produção.
- **Backup por timer do systemd no host, com `docker exec pg_dump`** — dá `Persistent=true` (recupera execução perdida), estado `failed` e log no journal sem instalar nada novo, e o `pg_dump` é o da própria versão 18 do banco. Alternativa descartada: um container "cron" no compose, que precisaria de rede para o banco, de um volume de backups e de um agendador dentro do container, com menos visibilidade de falha.
- **Formato `pg_dump -Fc` (custom), validado com `pg_restore --list`** — é compacto, permite restaurar por tabela e a listagem prova que o arquivo não está truncado. Alternativa descartada: SQL puro com `gzip`, que não valida o arquivo sem restaurá-lo.
- **Retenção por data de modificação (`-mtime +30`), depois de um backup bom** — simples e previsível, e um backup quebrado não esvazia o histórico. Alternativa descartada: manter os N últimos arquivos, que apaga backups bons se o timer disparar várias vezes num dia.
- **Teste de restauração como `verify` num banco temporário do mesmo Postgres** — não precisa de outro servidor nem toca no banco vivo, e compara estrutura e migrações, o que mostra que o dump é completo. Alternativa descartada: restaurar num container novo, que pede imagem, rede e limpeza a mais para o mesmo resultado.
- **Sem Access List em produção; a proteção é o login do app, o rate limit por `X-Real-IP` e a senha de no mínimo 12 caracteres** (ADR 0003) — o objetivo é o acesso público pelo celular e pelo PWA, que a Access List do proxy (autenticação básica) impediria. Alternativa descartada: manter a Access List, que quebra o PWA, o push e a API de leitura.
- **Os pontos do ADR 0007 "a rever antes da produção"** (recomendação da triagem): (a) a chave de deploy não existe em produção, então o risco de "qualquer um com a chave publica qualquer imagem" não se aplica; (b) o app continua em `npm_default` e aceita o `X-Real-IP` que o proxy escreve; um outro container dessa rede poderia forjar o cabeçalho e contornar o limite de 5 logins por minuto, mas ainda precisaria da senha. Aceito esse risco, porque são containers seus no mesmo servidor e o app guarda uma agenda pessoal sem dados sensíveis. Alternativa descartada: uma rede só do kairo com o Nginx Proxy Manager conectado por `docker network connect`, que se perde se o container do proxy for recriado e derrubaria a produção. Você pode escolher essa alternativa ao revisar a spec.
- **Dump com a senha dos usuários (hash) fica em `/var/backups/kairo-prod`, `700`, de `root`** — o backup tem dados do dono do app, então não pode ficar legível por outros usuários do servidor. Alternativa descartada: nenhuma relevante.

**Fontes da documentação:**

- Next.js 16.4.3 — `node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/output.md`, já usada pela #38. Nenhuma mudança de código do Next nesta issue.
- Better Auth 1.7.14 — `node_modules/@better-auth/core/dist/types/init-options.d.mts` (`advanced.ipAddress.ipAddressHeaders`, cookies `Secure` por padrão em produção), já usada pela #38. Nenhuma mudança de código do app nesta issue.
- PostgreSQL 18 (`pg_dump`, `pg_restore`, `createdb`) — não verificada; os comandos são conferidos no CA7 a CA12 contra um Postgres 18 real (`--help` do container).
- systemd (`OnCalendar` com fuso, `Persistent=`) — não verificada; conferir com `systemd-analyze calendar` no servidor (Ubuntu 24.04) ao instalar.
- Nginx Proxy Manager 2.14 — as opções de SSL (Force SSL, HTTP/2, HSTS) seguem o que o README da homologação já registra; não verificada para o HSTS.
- Docker Compose e Docker Buildx — não verificada além do que a #38 usou.
- gh 2.103.3 — nenhum comando do `gh` entra no desenho técnico.

**ADR:** `docs/adr/0019-producao-no-mesmo-servidor-com-backup-por-timer.md` (novo, status `proposto`).

## Testes

- **Backup (CA7 a CA12):** `make backup-test` roda o `scripts/test-backup.sh` contra um Postgres 18 descartável. Passos: subir o container, aplicar as migrações, inserir uma tarefa, `run`, conferir arquivo, permissões e `pg_restore --list`; aplicar `touch -d` em dumps de 29, 30 e 31 dias e rodar de novo; parar o container e rodar para ver a falha sem apagar nada; `verify` no dump bom, no corrompido e com uma tabela criada depois do backup; `status` com dump novo, velho e sem dump; duas execuções simultâneas. Cada passo imprime `ok` ou `FALHOU`, e o script sai com erro se algum falhar.
- **Deploy (CA2 a CA4):** manuais, na máquina de desenvolvimento, sem servidor: o `make prod-deploy` tem de sair antes de abrir o SSH. O caminho completo até o servidor só é exercido em produção.
- **Compose (CA1):** `docker compose config` com o `.env.example` e conferência do resultado.
- **Script compartilhado (CA5 e CA6):** na homologação real, depois de `make homolog-install` da branch. Registre no PR o comando e o resultado de cada um. Atenção: depois de `make homolog-install` da branch, o deploy automático da homologação falha com "rode make homolog-install" até o merge e um novo `make homolog-install` da `main`.
- **README (CA13):** seguir o runbook até o ponto que dá sem o servidor de produção; o resto é conferido por você.
- **Regressão (CA14):** `make lint`, `make test` e `make e2e`.
- **Produção (CA15 a CA18):** feitos por você ao fim do runbook.

## Passos de produção

1. Escolher o domínio ou subdomínio e criar o registro DNS `A` para o IP do servidor, sem o proxy do Cloudflare (como na homologação).
2. Acrescentar `host <domínio>` em `.fabrica/producao.txt` e rodar `/fabrica:setup` de novo (o arquivo já lista `/opt/kairo-prod` e `kairo-prod-`).
3. Criar `/opt/kairo-prod/.env` no servidor a partir de `deploy/prod/.env.example`, com segredos novos (`openssl rand -hex 24` para o Postgres e `openssl rand -base64 32` para o `BETTER_AUTH_SECRET`), um par VAPID próprio (`make vapid-keys`) e a chave do OpenRouter, se for usar a captura com linguagem natural; `chmod 600`.
4. `make prod-install`.
5. Depois do merge, na `main` atualizada, `make prod-deploy`.
6. No Nginx Proxy Manager: proxy host para o domínio, esquema `http`, destino `kairo-prod-app` porta `3000`, **sem Access List**, "Block Common Exploits" ligado, certificado Let's Encrypt novo e, editando depois de salvar, Force SSL, HTTP/2 e HSTS.
7. `make prod-user-create EMAIL=<seu e-mail>`.
8. No servidor, `systemctl start kairo-prod-backup.service` e, na sua máquina, `make prod-backup-status` e `make prod-backup-verify`.
9. Conferir o CA15 a CA18.
10. Repetir o `make prod-backup-verify` uma vez por mês (teste de restauração do PRD) e guardar o `.env` no gerenciador de senhas.

## Riscos e dúvidas

- **Domínio ainda não decidido:** só o runbook e o `.env` dependem dele (`BETTER_AUTH_URL`, o proxy host e o `.fabrica/producao.txt`). A implementação e os CA1 a CA14 não.
- **A mudança no script de deploy afeta a homologação em uso:** o `make homolog-install` precisa rodar de novo depois do merge, senão o deploy automático da homologação falha pela checagem de hash. Está no PR e no README.
- **Os literais de produção estão bloqueados para o agente** (`/opt/kairo-prod`, `kairo-prod-` e o host quando for acrescentado): a implementação e os testes não rodam comando que os cite. O `backup.sh` e o `test-backup.sh` recebem nomes e diretórios por variável justamente para isso.
- **Backup no mesmo servidor:** perder o servidor perde o banco e os backups (risco aceito no PRD). O teste de restauração prova que o arquivo serve, não que ele sobrevive ao servidor.
- **`flock` e `systemd` no servidor:** o `flock` vem no `util-linux` do Ubuntu 24.04, e o `OnCalendar` com fuso exige systemd 235 ou mais (o 24.04 traz o 255). Conferir com `systemd-analyze calendar` ao instalar.
- **Memória:** o servidor tem uns 1,4 GB livres, e a homologação já usa uns 640 MiB de limite. Dois ambientes somam uns 1,3 GB de limite; se faltar memória, o limite do app da homologação pode baixar ou a homologação ser parada.
- **OpenRouter na homologação:** o `compose.yaml` da homologação não repassa `OPENROUTER_API_KEY`, então a captura com linguagem natural fica desligada lá. A spec não corrige isso (fora de escopo) e só deixa a produção pronta para usá-la.

## Histórico

- 2026-11-12: criação.
- 2026-11-17: aprovada pelo usuário (label `spec-aprovada`); início da implementação.
