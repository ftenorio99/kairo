# PRD: kairo

**Status:** aprovado · **Atualizado em:** 2026-11-23

## Resumo

O kairo é um web app pessoal que junta compromissos e tarefas numa visão única de dia, semana e mês. Substitui o Google Agenda e o app de tarefas atual do usuário. Uso por uma pessoa só, no celular (Android) e no computador, com uma API para que outro aplicativo do usuário consulte a agenda e as tarefas e conclua tarefas.

## Problema

Os compromissos ficam no Google Agenda e as tarefas num app separado. Para saber o que precisa ser feito no dia, é preciso olhar dois lugares, e o que está num não aparece no outro. O objetivo é ter um lugar só, que também avise na hora certa, como o Google Agenda faz hoje.

## Público

Um usuário: o próprio autor do projeto. Usa o celular Android ao longo do dia e o computador para planejar. Não há compartilhamento nem outros perfis.

## Objetivos e métricas de sucesso

| Objetivo                 | Como medir                                                                                                         | Meta do MVP                  |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------ | ---------------------------- |
| Trocar de app de verdade | Dias seguidos usando só o app, sem abrir o Google Agenda nem o app de tarefas antigo (registro do próprio usuário) | 14 dias seguidos             |
| Não perder compromissos  | Lembretes push entregues no horário ÷ lembretes agendados (log de envio do servidor)                               | ≥ 99%, com atraso ≤ 1 minuto |
| Uso diário               | Dias com pelo menos um acesso, nas duas semanas de teste                                                           | 14 de 14                     |

## Escopo do MVP

| ID  | Funcionalidade            | Prioridade            | Descrição                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| --- | ------------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | Login                     | obrigatória           | Acesso protegido por login de um único usuário. Sem cadastro público.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| F2  | Tarefas                   | obrigatória           | Criar, editar, concluir e excluir tarefas, com data e hora de vencimento opcionais e descrição opcional em texto simples.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| F3  | Eventos                   | obrigatória           | Criar, editar e excluir eventos com início, fim, local e descrição.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| F4  | Visão do dia e da semana  | obrigatória           | Eventos e tarefas juntos, em ordem de horário; tarefas sem hora aparecem no topo do dia. O dia mostra o progresso (concluídas/total), sem análises de ritmo.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| F5  | Lembretes por push        | obrigatória           | Notificação no celular e no navegador no horário do lembrete de um evento ou tarefa.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| F6  | PWA responsivo            | obrigatória           | Telas que funcionam no celular e no computador; instalável na tela inicial do Android.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| F7  | Eventos recorrentes       | obrigatória           | Repetição diária, semanal, mensal e anual, com fim opcional. Editar ou excluir "só este" ou "este e os próximos".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| F8  | Visão mensal              | obrigatória           | Calendário do mês com eventos e tarefas com data.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| F9  | Vários lembretes por item | obrigatória           | Mais de um lembrete por evento ou tarefa (ex.: 1 dia antes e 15 minutos antes).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| F10 | Tarefas recorrentes       | obrigatória           | Ao concluir uma tarefa recorrente, a próxima ocorrência é criada com a nova data.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| F11 | Listas                    | obrigatória           | Agrupar tarefas em listas (ex.: Casa, Trabalho, Compras) e filtrar por lista.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| F12 | Prioridade                | obrigatória           | Prioridade alta, média ou baixa em tarefas, com ordenação por prioridade.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| F13 | Captura rápida            | obrigatória           | Campo visível nas telas Hoje e Semana para anotar uma tarefa só com o título; ela vai para uma caixa de entrada para ser organizada depois.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| F14 | Linguagem natural         | obrigatória           | Na captura rápida, interpretar frases como "dentista amanhã 15h" e preencher título, data, hora e tipo (evento ou tarefa) usando IA via API. O usuário confirma antes de salvar.                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| F15 | Busca                     | obrigatória           | Buscar tarefas e eventos por texto no título e na descrição.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| F16 | Modo escuro               | obrigatória           | Tema claro e escuro, seguindo o sistema por padrão.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| F20 | API de leitura            | obrigatória           | API REST em JSON para outro aplicativo do usuário consultar tarefas, eventos e listas e concluir tarefas. A única escrita é concluir uma tarefa: só a ocorrência atual, e numa tarefa recorrente a conclusão cria a próxima, como na F10; ocorrências futuras expandidas não podem ser concluídas. Autenticação por token de API (`Authorization: Bearer`), gerado e revogado nas configurações, com escopo escolhido na criação: "leitura" ou "leitura e conclusão". Eventos e tarefas recorrentes são entregues como ocorrências expandidas dentro de um intervalo de datas. Filtro "alterados desde" para o outro app consultar só o que mudou. |
| F17 | Time blocking             | desejável             | Arrastar uma tarefa para um horário da agenda, reservando o tempo para ela, com estimativa de duração na tarefa.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| F18 | Subtarefas                | desejável             | Checklist dentro de uma tarefa.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| F19 | Importar convite .ics     | desejável             | Importar o arquivo .ics anexado a convites recebidos por e-mail.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| F21 | Foco                      | desejável             | Modo foco numa tarefa, com cronômetro estilo Pomodoro, sessões e pausa das notificações. Depois do MVP.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| F22 | Atalhos de teclado        | desejável             | Atalhos no computador: N nova tarefa, K busca (F15), T hoje, M mês, S semana, L tarefas, Esc fecha, ? mostra a lista dos atalhos.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| F23 | Gestos no mobile          | desejável             | Deslizar para concluir ou reagendar uma tarefa e puxar para atualizar.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| F24 | Reordenar tarefas         | sugestão implementada | Mudar a ordem das tarefas arrastando.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

## Fora de escopo

- Compartilhamento, convites e mais de um usuário: o app é de uma pessoa só.
- Integração ou sincronização com o Google Agenda: o app substitui o Google em vez de conversar com ele.
- Importação de dados antigos do Google Agenda ou do app de tarefas: o uso começa do zero.
- Convites recebidos de outras pessoas: continuam chegando pelo Google e são copiados à mão para o app (F19 fica para depois do MVP).
- Uso offline: o app precisa de conexão; sem internet, mostra um aviso.
- Mais de um fuso horário.
- App nativo e suporte a iPhone (push no iOS não é testado nem garantido).
- Anexos em eventos e tarefas.
- Tags além das listas, projetos e hierarquia de tarefas: as tarefas se agrupam só por listas (F11).
- Status intermediário de tarefa ("em andamento"): a tarefa é aberta ou concluída.
- Markdown na descrição da tarefa: o texto é simples no MVP.
- Campo de link de reunião no evento: o link vai no local ou na descrição (F3).
- Densidade da lista e cor de destaque configuráveis.
- Escrita pela API além de concluir tarefa (criar, editar, excluir, reabrir), webhooks e OAuth: a API do MVP lê e conclui tarefas, autenticada por token, e o outro app consulta quando precisa.

## Requisitos não funcionais

- **Lembretes:** entregues com atraso de no máximo 1 minuto; cada envio é registrado em log (horário previsto, horário enviado, resultado).
- **Dispositivos:** Chrome no Android (instalado como PWA ou não) e navegadores de computador atuais.
- **Desempenho:** as visões de dia, semana e mês carregam em menos de 1 segundo com um ano de dados.
- **Segurança:** HTTPS, sessão com expiração e nenhuma página ou API acessível sem login ou token válido.
- **API (F20):** tokens guardados só como hash e exibidos uma única vez na criação; cada token pode ser revogado sozinho; cada token tem escopo "leitura" ou "leitura e conclusão", e os tokens criados antes da conclusão ficam só de leitura; limite de requisições por token; registro do último uso de cada token.
- **Acessibilidade:** navegação por teclado e contraste adequado nos dois temas.
- **Dados:** backup diário automático do Postgres, guardado no próprio servidor, com retenção de 30 dias.

## Restrições e premissas

- Stack do piloto: Next.js (App Router) + TypeScript, PostgreSQL com **Drizzle**, Vitest e Playwright, ESLint + Prettier, Docker no Hetzner.
- Fuso horário único: America/Sao_Paulo.
- F14 usa um modelo de linguagem via API. Só o texto digitado na captura rápida é enviado, com teto de custo mensal.
- Prazo: o escopo foi mantido completo por decisão do usuário, mesmo passando da meta de 4 a 6 semanas do piloto (estimativa: 32 a 38 dias de trabalho humano, já com a F20).
- Sem dados sensíveis de saúde ou pagamento.

## Riscos

| Risco                                                                | Impacto | Mitigação                                                                                                                                                                            |
| -------------------------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Escopo passa das 6 semanas do piloto                                 | médio   | F14 fica por último no fatiamento e pode ser cortada sem afetar o resto; reavaliar o escopo ao fim da semana 3.                                                                      |
| Lembrete não chega ou chega atrasado, e um compromisso é perdido     | alto    | Agendador com log de cada envio, teste ponta a ponta do fluxo de lembrete e alerta quando um envio falhar.                                                                           |
| Perda do servidor leva junto os dados e o backup (risco aceito)      | alto    | Backup diário com retenção de 30 dias e teste de restauração; revisar a opção de backup externo depois do MVP.                                                                       |
| Recorrência com exceções gera bugs ("só este", "este e os próximos") | médio   | Usar uma biblioteca de regras de recorrência (padrão RRULE) e cobrir os casos de exceção com testes unitários.                                                                       |
| Custo ou erro de interpretação na linguagem natural                  | baixo   | Teto de custo mensal, confirmação antes de salvar e volta para o formulário normal se a IA falhar.                                                                                   |
| Convites copiados à mão são esquecidos                               | médio   | Hábito de copiar ao receber; F19 como próxima funcionalidade depois do MVP.                                                                                                          |
| Abandono por fricção no uso diário                                   | médio   | Captura rápida sempre visível e visão do dia como tela inicial.                                                                                                                      |
| Token de API vazado expõe a agenda e as tarefas                      | médio   | Escopo por token (leitura por padrão; a única escrita é concluir tarefa), token guardado como hash, revogação individual, HTTPS e registro do último uso para notar acesso estranho. |

## Perguntas em aberto

- Método de login de F1 (senha, passkey ou link mágico por e-mail): decidir na spec de F1.
- Provedor, modelo e teto de custo da IA de F14 (preferência pelo OpenRouter da fábrica).
- Adotar backup externo depois do MVP?
- Qual é o aplicativo que vai consumir a API de F20 e de quais campos ele precisa? Define o formato final das respostas na spec de F20.

## Fatiamento

Itens de 1 a 2 dias de trabalho humano, agrupados por marco e em ordem de dependência dentro de cada marco. O número do item é fixo: não renumere; item novo recebe o próximo número livre.

### M1 · Base (F1)

- **1.** Criar o app Next.js com TypeScript, ESLint, Prettier, Vitest, Makefile e CI (base) · #2
- **2.** Configurar Postgres com Drizzle e ambiente local em Docker (base) · depende de 1 · #6
- **3.** Login de usuário único (F1) · depende de 2 · #8

### M2 · Tarefas (F2, F11, F12)

- **5.** Modelo e API de tarefas (F2) · depende de 3 · #10
- **6.** Telas de tarefas: criar, editar, concluir e excluir (F2) · depende de 5 · #11
- **7.** Listas e prioridade de tarefas (F11, F12) · depende de 6 · #12

### M3 · Agenda (F3, F4)

- **8.** Modelo, API e telas de eventos (F3) · depende de 3 · #16
- **9.** Visão do dia e da semana com eventos e tarefas juntos (F4) · depende de 6, 8 · #17
- **24.** Ambiente de homologação no Hetzner em Docker, com acesso restrito e deploy manual (base) · depende de 2, 3 · #38
- **25.** Deploy automático da homologação a cada merge na `main` (base) · depende de 24 · #44
- **26.** Log de erros da homologação: erros do app em log estruturado e um comando que lista os recentes, agrupados (base) · depende de 24 · #45

### M4 · PWA e lembretes (F5, F6, F9)

- **10.** Layout responsivo e PWA instalável (F6) · depende de 9 · #24
- **11.** Inscrição de push e envio de notificação (F5) · depende de 10 · #25
- **12.** Agendador de lembretes com log de envio (F5) · depende de 5, 8, 11 · #26
- **13.** Vários lembretes por item (F9) · depende de 12 · #27

### M5 · Recorrência e visão mensal (F7, F8, F10)

- **14.** Regras de recorrência e exibição de eventos recorrentes (F7) · depende de 9 · #49
- **15.** Editar e excluir "só este" e "este e os próximos" (F7) · depende de 14 · #50
- **16.** Tarefas recorrentes (F10) · depende de 6, 14 · #51
- **17.** Visão mensal (F8) · depende de 9, 14 · #52

### M6 · API de leitura (F20)

- **18.** Tokens de API: gerar, listar e revogar nas configurações (F20) · depende de 3 · #69
- **19.** Autenticação da API por token, com limite de requisições e último uso, e endpoints de leitura de listas e tarefas, com filtro "alterados desde" (F20) · depende de 7, 16, 18 · #70
- **27.** Endpoint de eventos com ocorrências expandidas e ocorrências futuras das tarefas recorrentes na API (F20) · depende de 14, 19 · #80
- **28.** Concluir tarefa pela API, com escopo "leitura e conclusão" no token; numa tarefa recorrente, a conclusão cria a próxima ocorrência (F20) · depende de 16, 19 · #121

### M7 · Captura e extras (F13, F14, F15, F16)

- **20.** Captura rápida e caixa de entrada (F13) · depende de 6 · #71
- **21.** Busca (F15) · depende de 6, 8 · #72
- **22.** Modo escuro (F16) · depende de 1 · #73
- **23.** Linguagem natural na captura rápida (F14) · depende de 8, 20 · #74

### M8 · Produção

- **4.** Produção com HTTPS público e backup diário (base) · depende de 2, 3, 24 · #9

### M9 · Reordenação (F24)

- **29.** Reordenar tarefas arrastando (F24) · depende de 7 · #125

## Histórico

- 2026-10-28: criação.
- 2026-10-28: inclui a API de leitura para outro aplicativo (F20) como obrigatória.
- 2026-10-28: produto batizado de kairo; PRD aprovado.
- 2026-10-29: deploy (item 4) movido para o marco M8 · Produção, para depois da primeira versão local completa (decisão na triagem da #9).
- 2026-11-04: item 4 dividido. A homologação (item 24) entra no M3, e o item 4 fica no M8 com o HTTPS público e o backup diário. Revê a decisão de 29/10.
- 2026-11-04: item 24 dividido. Ele fica com a homologação e o deploy manual, entregues na #38, e o deploy automático (item 25) e o log de erros (item 26) entram no M3.
- 2026-11-08: item 19 dividido na triagem da #70. Ele fica com a autenticação da API e os endpoints de listas e tarefas, e os eventos com ocorrências expandidas (item 27) entram no M6.
- 2026-11-23: aplica as decisões do mapeamento de layout (`docs/mapeamento-layout-prd.md`, 30/10): F2, F4 e F17 ajustadas, F21 a F24 desejáveis e os descartes em "Fora de escopo".
- 2026-11-23: a F20 passa a concluir tarefas, com escopo por token (item 28 no M6).
- 2026-11-23: F24 (reordenar tarefas) entra no fatiamento como item 29, no M9. F17, F18, F19, F21, F22 e F23 ficam adiados, fora do MVP.

### Mudanças

| Data       | Tipo    | F    | Motivo                                                                                                                                                                    | Decisão                               | Issues   |
| ---------- | ------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | -------- |
| 2026-11-04 | incluir | base | Fechar o loop da fábrica sem esperar o M8: revisão do produto rodando num ambiente real e erros voltando como issues. Revê a decisão de 29/10 na triagem da #9.           | aceita                                | —        |
| 2026-11-04 | alterar | base | O item 4 perde a imagem e o deploy, que vão para o item 24, e fica com o HTTPS público e o backup diário. Passa a depender do item 24.                                    | aceita                                | #9       |
| 2026-11-04 | incluir | base | O deploy automático a cada merge na `main` saiu da #38, que entregou a homologação com deploy manual.                                                                     | aceita                                | —        |
| 2026-11-04 | incluir | base | O log de erros saiu da #38. Escopo: log estruturado e um comando que lista os erros recentes, de onde as issues são abertas; issue automática fica de fora.               | aceita                                | —        |
| 2026-11-04 | alterar | base | O item 24 passa a descrever só o que a #38 entregou: homologação com acesso restrito e deploy manual.                                                                     | aceita                                | #38      |
| 2026-11-08 | alterar | F20  | O item 19 passava de 2 dias com a validação do token, o limite e o último uso vindos da #69. Fica com a autenticação da API e os endpoints de listas e tarefas.           | aceita                                | #70      |
| 2026-11-08 | incluir | F20  | Os eventos com ocorrências expandidas e as ocorrências futuras das tarefas recorrentes saíram do item 19 e viraram o item 27.                                             | aceita                                | #80      |
| 2026-11-23 | alterar | F2   | Decisão do mapeamento de layout: descrição opcional em texto simples, já entregue; Markdown fica para depois.                                                             | aceita                                | #10, #11 |
| 2026-11-23 | alterar | F4   | Decisão do mapeamento de layout: progresso do dia (concluídas/total), já entregue, sem análises de ritmo.                                                                 | aceita                                | #17      |
| 2026-11-23 | alterar | F17  | Decisão do mapeamento de layout: a estimativa de duração da tarefa entra com o time blocking.                                                                             | aceita                                | —        |
| 2026-11-23 | incluir | F21  | Decisão do mapeamento de layout: Foco/Pomodoro como desejável pós-MVP; a aba Foco saiu do layout.                                                                         | aceita                                | —        |
| 2026-11-23 | incluir | F22  | Decisão do mapeamento de layout: atalhos de teclado como desejável.                                                                                                       | aceita                                | —        |
| 2026-11-23 | incluir | F23  | Decisão do mapeamento de layout: gestos no mobile como desejável.                                                                                                         | aceita                                | —        |
| 2026-11-23 | incluir | F24  | Decisão do mapeamento de layout: reordenar tarefas arrastando como desejável.                                                                                             | aceita                                | —        |
| 2026-11-23 | alterar | —    | Registrar em "Fora de escopo" os descartes do mapeamento de layout (tags, projetos, status "em andamento", Markdown, link de reunião, densidade e cor).                   | aceita                                | —        |
| 2026-11-23 | alterar | F20  | O outro aplicativo do usuário precisa concluir tarefas. Só concluir (sem reabrir), com escopo por token e tarefas recorrentes tratadas como no app. Vira o item 28 no M6. | aceita                                | #69, #70 |
| 2026-11-23 | incluir | F24  | Decisão do usuário: reordenar tarefas entra no fatiamento como item 29, no M9. Depende da lista e da prioridade (item 7).                                                 | aceita                                | —        |
| 2026-11-23 | incluir | F17  | Desejável fora do MVP. Fica adiado e será reavaliado depois do MVP.                                                                                                       | adiada: fora do MVP, reavaliar depois | —        |
| 2026-11-23 | incluir | F18  | Desejável fora do MVP. Fica adiado e será reavaliado depois do MVP.                                                                                                       | adiada: fora do MVP, reavaliar depois | —        |
| 2026-11-23 | incluir | F19  | Desejável fora do MVP. Fica adiado e será reavaliado depois do MVP.                                                                                                       | adiada: fora do MVP, reavaliar depois | —        |
| 2026-11-23 | incluir | F21  | Desejável fora do MVP. Fica adiado e será reavaliado depois do MVP.                                                                                                       | adiada: fora do MVP, reavaliar depois | —        |
| 2026-11-23 | incluir | F22  | Desejável fora do MVP. Fica adiado e será reavaliado depois do MVP.                                                                                                       | adiada: fora do MVP, reavaliar depois | —        |
| 2026-11-23 | incluir | F23  | Desejável fora do MVP. Fica adiado e será reavaliado depois do MVP.                                                                                                       | adiada: fora do MVP, reavaliar depois | —        |
| 2026-12-10 | alterar | F22  | Retomada pela #133, com N e K sem modificador (o navegador reserva ⌘N/Ctrl+N para uma janela nova). Revê o adiamento de 23/11.                                            | aceita                                | #133     |
| 2026-12-10 | alterar | F22  | Acrescenta S para a visão da semana e L para a tela de tarefas, com as mesmas regras de bloqueio dos outros atalhos.                                                      | aceita                                | #135     |
| 2026-12-10 | alterar | F22  | Acrescenta ? para mostrar num painel a lista dos atalhos e o que cada um faz, com as mesmas regras de bloqueio dos outros atalhos.                                        | aceita                                | #137     |
| 2026-12-11 | alterar | F18  | Sai de "adiada: fora do MVP, reavaliar depois": a #180 é a reavaliação. Checklist na tarefa, com o progresso na lista e na busca.                                         | aceita                                | #180     |
