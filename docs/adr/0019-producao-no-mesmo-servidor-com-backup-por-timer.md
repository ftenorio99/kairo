# ADR 0019: Produção no mesmo servidor, com script de deploy compartilhado e backup por timer do systemd

**Status:** substituído pelo [ADR 0021](0021-producao-no-padrao-do-stoa.md) (deploy) e pelo [ADR 0022](0022-backup-no-padrao-do-servidor.md) (backup) · **Data:** 2026-11-12 · **Origem:** issue #9

## Contexto

O ADR 0007 fixou o deploy em Docker no servidor `n8n` (Hetzner, arm64), atrás do Nginx Proxy Manager, e deixou dois pontos para rever antes da produção: a chave de deploy que publica qualquer imagem e os containers da rede `npm_default` que alcançam o app sem a Access List e podem forjar o `X-Real-IP`. O PRD pede HTTPS público e backup diário do Postgres, guardado no próprio servidor, com retenção de 30 dias e teste de restauração. A produção é o único ambiente com dados reais, e o agente da fábrica não a alcança (ADR 0006 da fábrica).

## Decisão

A produção é um segundo ambiente no mesmo servidor, com o desenho da homologação, publicado só por `make prod-deploy` (de `origin/main`, com confirmação) e usando o mesmo script de deploy do servidor, parametrizado por ambiente. Os backups saem de um timer do systemd no host, com `pg_dump -Fc` por `docker exec`, e o teste de restauração é um comando que restaura o dump num banco temporário e o compara com o banco vivo.

## Alternativas consideradas

| Alternativa                                                 | Por que não                                                                                      |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Copiar o script de deploy para a produção                   | Duplica o script e deixa o caminho de produção sem teste possível antes do merge.                |
| Deploy automático de produção pelo GitHub Actions           | Guardaria no GitHub uma chave com acesso à produção.                                             |
| Mesmo nome de imagem (`kairo`) nos dois ambientes           | A limpeza de um ambiente poderia apagar a imagem de volta do outro.                              |
| Container "cron" de backup no compose                       | Pede rede para o banco, volume e agendador dentro do container, com menos visibilidade de falha. |
| Dump em SQL com `gzip`                                      | Não valida o arquivo sem restaurá-lo.                                                            |
| Rede só do kairo, com o Nginx Proxy Manager conectado a ela | A conexão se perde se o container do proxy for recriado e derrubaria a produção.                 |
| Manter a Access List do proxy em produção                   | A autenticação básica quebra o PWA, o push e a API de leitura.                                   |

## Consequências

- O `deploy/server-deploy.sh` e o `deploy/install.sh` servem aos dois ambientes; mexer neles pede `make homolog-install` e `make prod-install`.
- Produção e homologação dividem a RAM do servidor (uns 1,4 GB livres): os limites dos dois somam uns 1,3 GB.
- O app de produção aceita o `X-Real-IP` de qualquer container da rede `npm_default`. O risco é aceito: o atacante ainda precisaria da senha, e o servidor só tem containers do dono. Revisar se o servidor passar a hospedar serviços de terceiros.
- O backup fica no mesmo servidor (risco aceito no PRD). O teste de restauração prova que o arquivo serve, não que ele sobrevive à perda do servidor; um backup externo fica para depois do MVP.
- O diretório de backups tem o hash das senhas do dono: `700`, de `root`.
- A falha do backup aparece como unidade `failed` do systemd e no `backup.sh status`; não há alerta ativo.
