# Runbook: produção do kairo para o stoa, com Postgres 19

Troca da produção do `make prod-deploy` (ADR 0019) para o padrão do `stoa` (ADR 0021), com o banco do Postgres 18 para o `postgres:19.0-alpine` num volume novo, por dump e restauração. Quem roda é você, uma caixa por vez, conferindo a saída antes da próxima. Nenhuma caixa traz segredo: as senhas ficam no `.env` do servidor e no seu gerenciador de senhas.

**Antes de começar**

- O PR da issue #207 está na `main`, e o seu clone do kairo está na `main` atualizada.
- O `stoa` está clonado e atualizado na sua máquina, com o `app-publish` no `PATH`.
- O ensaio local (seção 0) passou.
- **Tempo fora do ar:** do passo 2 ao passo 7, de 5 a 15 minutos com o banco do tamanho de hoje. O resto roda com o app no ar.
- **O que não muda:** o `.env` de `/opt/kairo-prod`, o proxy host do Nginx Proxy Manager (o destino continua `kairo-prod-app:3000`), o backup diário e o volume do Postgres 18 (`kairo-prod-pgdata`), que fica intacto por 30 dias.

## 0. Ensaio local da troca e da volta

Roda na sua máquina, com Docker, antes da produção. Ele prova que a troca no lugar funciona: a rede `kairo-prod_internal` muda de configuração e precisa ser removida, e as contagens do banco 18 são tiradas com ele no ar.

> **Atenção:** o ensaio usa na sua máquina os mesmos nomes da produção: containers `kairo-prod-app` e `kairo-prod-db`, redes `kairo-prod_internal`, `kairo-prod_egress` e `npm_default`, e volumes `kairo-prod-pgdata` e `kairo-prod-pgdata19`. Se algum deles já existir na sua máquina, pare e remova-o antes. A última caixa apaga tudo.

As imagens são geradas com `docker build`, na arquitetura da sua máquina: o `make release-images` gera `linux/arm64` e não existe no commit antigo. Todas as caixas do ensaio rodam no mesmo terminal, na raiz do clone do kairo.

**0.1. Pasta do ensaio, as duas pilhas e as duas imagens**

Antes de tudo, confira que o Docker é o da sua máquina, e não o do servidor: a limpeza do 0.6 apaga um volume com o nome do volume da produção. Numa sessão SSH no servidor, o `docker context` também é `default` e o `DOCKER_HOST` também é vazio, então o que decide é o nome da máquina do Docker. Se a saída não for `docker local: ok`, pare aqui e saia do servidor.

```sh
hostname
[ "$(docker info --format '{{.Name}}')" != n8n ] && echo "docker local: ok" || echo "PARE: este Docker é o do servidor"
```

Antes de cada caixa do ensaio, confira que o prompt é o da sua máquina.

```sh
ANTIGO=e876c864bc1b2b919f737b8db7f9b0fc5c80e24b   # versão no ar na produção, sem as migrações 0015 a 0017
E="$(mktemp -d)"
git show "$ANTIGO:deploy/prod/compose.yaml" > "$E/compose-18.yaml"
cp deploy/prod/compose.yaml "$E/compose-19.yaml"
printf '%s\n' POSTGRES_PASSWORD=ensaio BETTER_AUTH_SECRET=ensaio-segredo-sem-uso-real \
  BETTER_AUTH_URL=http://localhost:3000 KAIRO_TAG=antiga > "$E/.env"
docker network inspect npm_default >/dev/null 2>&1 || { docker network create npm_default; echo criada > "$E/npm-criada"; }
git worktree add "$E/antigo" "$ANTIGO"
docker build -t kairo-prod:antiga "$E/antigo"
git worktree remove "$E/antigo"
docker build -t kairo-prod:nova .
```

**0.2. Pilha antiga no ar, com dados de teste**

```sh
docker compose -f "$E/compose-18.yaml" up -d --wait
docker compose -f "$E/compose-18.yaml" --profile tools run --rm migrate
docker exec -i kairo-prod-db psql -U kairo -d kairo -X -v ON_ERROR_STOP=1 <<'SQL'
insert into "user" (id, name, email) values ('ensaio', 'Ensaio', 'ensaio@example.invalid');
insert into task (id, user_id, title) values ('ensaio-1', 'ensaio', 'Tarefa do ensaio');
SQL
```

**0.3. A troca, como na produção (passos 2 a 7, com `docker compose` no lugar do `app-deploy`)**

```sh
docker stop kairo-prod-app
docker exec kairo-prod-db pg_dump -U kairo -Fc kairo > "$E/troca-19.dump"
docker exec -i kairo-prod-db pg_restore --list < "$E/troca-19.dump" > /dev/null && echo "dump ok"
docker exec -i kairo-prod-db psql -U kairo -d kairo -X -At -v ON_ERROR_STOP=1 \
  < docs/producao-stoa-contagens.sql > "$E/contagens-18.txt"
docker rm -f kairo-prod-app kairo-prod-db
docker network rm kairo-prod_internal
export COMPOSE_PROJECT_NAME=kairo-prod APP_TAG=antiga
docker compose -f "$E/compose-19.yaml" up -d --wait db
docker exec -i kairo-prod-db pg_restore -U kairo -d kairo --no-owner --exit-on-error < "$E/troca-19.dump"
docker exec -i kairo-prod-db psql -U kairo -d kairo -X -At -v ON_ERROR_STOP=1 \
  < docs/producao-stoa-contagens.sql > "$E/contagens-19.txt"
diff "$E/contagens-18.txt" "$E/contagens-19.txt" && echo "contagens iguais"
docker compose -f "$E/compose-19.yaml" up -d --wait app
docker exec kairo-prod-app wget -qO- http://127.0.0.1:3000/api/health; echo
docker exec kairo-prod-db psql -U kairo -d kairo -At -c 'show server_version'
```

Deve terminar com `contagens iguais`, `{"status":"ok","database":"ok"}` e uma versão `19.0`.

**0.4. Um deploy da versão nova e a volta do código (passos 9 e 10)**

```sh
APP_TAG=nova docker compose -f "$E/compose-19.yaml" --profile deploy run --rm migrate
APP_TAG=nova docker compose -f "$E/compose-19.yaml" --profile deploy up -d --wait --no-deps app-candidate
APP_TAG=nova docker compose -f "$E/compose-19.yaml" --profile deploy rm -sf app-candidate
APP_TAG=nova docker compose -f "$E/compose-19.yaml" up -d --wait --no-deps app
APP_TAG=antiga docker compose -f "$E/compose-19.yaml" up -d --wait --no-deps app
docker exec kairo-prod-app wget -qO- http://127.0.0.1:3000/api/health; echo
```

O `migrate` aplica as migrações 0015, 0016 e 0017 no Postgres 19, e a versão antiga continua saudável sobre o banco já migrado (o mesmo caso do passo 10).

**0.5. A volta para o banco 18 (a seção "Voltar para o banco 18")**

```sh
unset COMPOSE_PROJECT_NAME APP_TAG
docker rm -f kairo-prod-app kairo-prod-db
docker network rm kairo-prod_internal kairo-prod_egress
docker compose -f "$E/compose-18.yaml" up -d --wait
docker exec -i kairo-prod-db psql -U kairo -d kairo -X -At -v ON_ERROR_STOP=1 \
  < docs/producao-stoa-contagens.sql | diff "$E/contagens-18.txt" - && echo "banco 18 intacto"
docker exec kairo-prod-app wget -qO- http://127.0.0.1:3000/api/health; echo
```

**0.6. Limpeza**

```sh
docker compose -f "$E/compose-18.yaml" down -v
docker volume rm kairo-prod-pgdata19
docker network rm kairo-prod_egress 2>/dev/null || true
[ -f "$E/npm-criada" ] && docker network rm npm_default
docker rmi kairo-prod:antiga kairo-prod:nova
rm -rf "$E"
```

## 1. Instalar e registrar a versão no ar

Na sua máquina, no clone do kairo na `main` atualizada. O `install` troca só os arquivos de `/opt/kairo-prod`: o `compose.yaml` antigo fica em `compose.yaml.anterior`, o `.env` não muda e nenhum container é recriado.

```sh
app-publish kairo-prod install
scp docs/producao-stoa-contagens.sql root@n8n:/root/
```

O `scp` leva a consulta das contagens (passos 4 e 6). No servidor (`ssh root@n8n`), registre a versão no ar, a tag de 7 caracteres da imagem `kairo-prod` em uso:

```sh
TAG_NO_AR="$(docker inspect --format '{{.Config.Image}}' kairo-prod-app | cut -d: -f2)"
echo "$TAG_NO_AR"
app-deploy kairo-prod adopt "$TAG_NO_AR"
```

Daqui até o passo 8, tudo roda no servidor, na mesma sessão SSH. Se ela cair, defina `T` de novo com a mesma data do passo 2.

## 2. Parar o app

O app fica fora do ar a partir daqui.

```sh
T=/var/backups/kairo-prod/troca-19-$(date +%Y%m%d)
echo "$T"
docker stop kairo-prod-app
```

## 3. Dump do banco 18

O nome `troca-19-*` fica fora do padrão `kairo-*` da retenção do `backup.sh`: este dump não é apagado em 30 dias.

```sh
(umask 077 && docker exec kairo-prod-db pg_dump -U kairo -Fc kairo > "$T.dump")
docker exec -i kairo-prod-db pg_restore --list < "$T.dump" > /dev/null && echo "dump ok"
ls -l "$T.dump"
```

## 4. Contagens do banco 18, ainda no ar

Linhas por tabela e as migrações aplicadas, gravadas ao lado do dump. A consulta é a de [`docs/producao-stoa-contagens.sql`](producao-stoa-contagens.sql), copiada para o servidor no passo 1.

```sh
docker exec -i kairo-prod-db psql -U kairo -d kairo -X -At -v ON_ERROR_STOP=1 \
  < /root/producao-stoa-contagens.sql > "$T.contagens.txt"
cat "$T.contagens.txt"
```

## 5. Remover os containers e a rede antigos, subir o banco novo e restaurar

A rede `kairo-prod_internal` passa a ser `internal: true`, e o Compose não muda a configuração de uma rede que já existe: ela e os dois containers ligados a ela saem antes. Os volumes não são tocados.

```sh
docker rm -f kairo-prod-app kairo-prod-db
docker network rm kairo-prod_internal
app-deploy kairo-prod compose up -d --wait db
docker exec -i kairo-prod-db pg_restore -U kairo -d kairo --no-owner --exit-on-error < "$T.dump"
docker exec kairo-prod-db psql -U kairo -d kairo -At -c 'show server_version'
```

A versão deve começar com `19.0`.

## 6. Comparar as contagens

```sh
docker exec -i kairo-prod-db psql -U kairo -d kairo -X -At -v ON_ERROR_STOP=1 \
  < /root/producao-stoa-contagens.sql > "$T.contagens-19.txt"
diff "$T.contagens.txt" "$T.contagens-19.txt" && echo "contagens iguais"
```

Sem `contagens iguais`, não siga: volte para o banco 18 (seção abaixo).

## 7. Subir o app na versão atual sobre o banco novo

O app volta ao ar aqui.

```sh
app-deploy kairo-prod compose up -d --wait app
app-deploy kairo-prod compose ps
```

## 8. Testar

```sh
docker exec kairo-prod-app wget -qO- http://127.0.0.1:3000/api/health; echo
systemctl start kairo-prod-backup.service && /usr/local/lib/kairo-prod/backup.sh status
/usr/local/lib/kairo-prod/backup.sh verify
```

O health deve responder `{"status":"ok","database":"ok"}`, e o `status` e o `verify` devem sair sem erro, agora com um dump do Postgres 19. No navegador, pelo domínio de produção: entre, confira suas tarefas e eventos, crie uma tarefa de teste e apague-a.

## 9. Primeiro deploy da `main`

Na sua máquina. A partir daqui, a volta para o banco 18 não é mais simples: o banco novo recebe as migrações da `main`.

```sh
app-publish kairo-prod deploy
app-publish kairo-prod version
```

## 10. Ensaio do rollback

```sh
app-publish kairo-prod rollback
app-publish kairo-prod version
```

O `rollback` volta só o código: as migrações 0015, 0016 e 0017 continuam no banco. As três só acrescentam (a coluna `priority` com padrão, a coluna `archived_at` que aceita nulo e a tabela `task_checklist_item`), e a versão anterior funciona sobre elas. O que você criar com prioridade, arquivamento de lista ou checklist continua no banco, mas a versão anterior não mostra. Confira no navegador e volte para a versão nova:

```sh
app-publish kairo-prod deploy
```

## Voltar para o banco 18 (só antes do passo 9)

No servidor. Remove os containers e as redes da pilha nova, põe de volta o `compose.yaml` anterior e sobe a pilha antiga sobre `kairo-prod-pgdata`, que não foi tocado. O `.env` ainda tem a `KAIRO_TAG` da versão no ar.

```sh
cd /opt/kairo-prod
docker rm -f kairo-prod-app kairo-prod-db
docker network rm kairo-prod_internal kairo-prod_egress 2>/dev/null || true
cp compose.yaml compose.yaml.stoa
cp compose.yaml.anterior compose.yaml
docker compose up -d --wait
docker exec kairo-prod-app wget -qO- http://127.0.0.1:3000/api/health; echo
```

Para tentar de novo depois, rode `app-publish kairo-prod install` (ele reinstala o `compose.yaml` do `stoa`) e recomece do passo 2. A versão registrada pelo `adopt` continua valendo.

## Depois de 30 dias

Com a produção estável no banco 19 e o backup diário rodando:

```sh
docker volume rm kairo-prod-pgdata
rm -f /usr/local/lib/kairo-prod/deploy /usr/local/lib/kairo-prod/env.conf
rm -f /opt/kairo-prod/compose.yaml.anterior /opt/kairo-prod/compose.yaml.stoa
sed -i '/^KAIRO_TAG=/d' /opt/kairo-prod/.env
```

O `backup.sh`, o timer e os dumps em `/var/backups/kairo-prod` ficam. O dump `troca-19-*` pode ser apagado à mão quando você quiser.
