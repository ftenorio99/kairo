# Mapeamento: layout do Stitch × PRD

**Data:** 2026-10-30 · **Projeto no Stitch:** `projects/2867764829754369187` ("Minimalist Task Calendar PWA") · **PRD:** [prd.md](prd.md)

O layout inicial do kairo foi gerado no Stitch antes de o fluxo da fábrica ter uma etapa de design. Ele foi comparado elemento por elemento com o PRD aprovado em 2026-10-28. Este documento registra o que diverge e a decisão do usuário sobre cada item, para orientar a atualização do PRD e a limpeza do layout.

Telas analisadas: Minhas Tarefas, Agenda & Calendário, Foco & Notas Detalhadas e Configurações & Experiência PWA (desktop, 1280 px), e as quatro versões mobile (390 px).

## 1. No layout e no PRD

| Elemento do layout                                                    | F               | Observação                                                  |
| --------------------------------------------------------------------- | --------------- | ----------------------------------------------------------- |
| Lista de tarefas com Hoje / Esta semana / Concluídas, checkbox e hora | F2, F4          | Ok                                                          |
| Prioridade Alta/Média/Baixa                                           | F12             | Uma tela usa "Normal" no lugar de "Média": padronizar       |
| Agenda com Dia / Semana / Mês                                         | F4, F8          | O mês só aparece como minicalendário                        |
| Tarefas do dia inteiro no topo da semana                              | F4              | Bate com "tarefas sem hora no topo do dia"                  |
| Evento com horário, local e descrição                                 | F3              | Ok                                                          |
| Tema claro, escuro e automático                                       | F16             | Ok                                                          |
| Instalar PWA; versões desktop e mobile                                | F6              | Ok                                                          |
| ⌘K para busca rápida                                                  | F15             | Só o atalho; falta a tela de resultados                     |
| Campo de nova tarefa com chips +Hoje/+Amanhã                          | F13             | O PRD pede só título e caixa de entrada; os chips são extra |
| Arrastar tarefa para um horário da grade                              | F17 (desejável) | O layout trata como central                                 |
| Subtarefas com progresso                                              | F18 (desejável) | O layout dá destaque                                        |

## 2. No layout e fora do PRD

### Descartados: contradizem o "Fora de escopo"

- Sincronização bidirecional com o Google Calendar, importação do Google Tasks e conta OAuth conectada.
- Modo offline: cache IndexedDB, Background Sync, "alterações sincronizam ao reconectar", limpar cache. O PRD pede um aviso quando não houver conexão.
- Anexos em tarefas.
- Participantes em eventos.

### Descartados: não servem a um usuário só

- Análises automáticas: foco sugerido pelo histórico de energia, ritmo previsto de conclusão, "em alta produtividade", resumo de horas da semana.
- Itens de app de desktop: iniciar com o sistema, verificar atualizações, número de build.
- Conteúdo de exemplo corporativo (sprints, daily, IDs de ticket, colegas, e-mails de empresa): trocar por exemplos da vida pessoal.

### Decisões do usuário

| Item                                                                         | Decisão                           | Efeito no PRD                                                                                              |
| ---------------------------------------------------------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Foco/Pomodoro (cronômetro, sessões, pausa de notificações)                   | Desejável pós-MVP                 | F nova desejável. A aba "Foco" sai do layout do MVP; a tela vira só o detalhe da tarefa                    |
| Descrição/notas da tarefa                                                    | Incorporar à F2, em texto simples | F2 ganha descrição opcional em texto simples. Markdown fica para depois                                    |
| Tags além das listas                                                         | Descartar                         | Só listas (F11). O layout troca as tags pelo nome da lista                                                 |
| Projetos/hierarquia                                                          | Descartar                         | —                                                                                                          |
| Status "Em andamento"                                                        | Descartar                         | Tarefa é aberta ou concluída                                                                               |
| Estimativa de duração                                                        | Junto com a F17                   | F17 continua desejável e passa a incluir a estimativa. O banco de tarefas arrastáveis sai do layout do MVP |
| Subtarefas                                                                   | F18 continua desejável            | Saem do layout do MVP                                                                                      |
| Atalhos de teclado (⌘N, ⌘K, T, M, Esc)                                       | Desejável                         | F nova desejável. ⌘K continua como entrada da busca (F15)                                                  |
| Gestos no mobile (deslizar para concluir ou reagendar, puxar para atualizar) | Desejável                         | F nova desejável                                                                                           |
| Reordenar tarefas arrastando                                                 | Desejável                         | F nova desejável                                                                                           |
| Progresso do dia ("6 de 9") e saudação                                       | Incorporar à F4                   | F4 mostra concluídas/total do dia, sem análises de ritmo                                                   |
| Densidade da lista e cor de destaque configuráveis                           | Descartar no MVP                  | —                                                                                                          |
| Link de reunião no evento                                                    | Descartar                         | O link vai no campo local ou na descrição (F3)                                                             |

As funcionalidades novas recebem IDs a partir de F21, sem renumerar as existentes.

## 3. No PRD e sem tela

| F                       | Falta desenhar                                                |
| ----------------------- | ------------------------------------------------------------- |
| F1                      | Tela de login                                                 |
| F3                      | Formulário de criar e editar evento                           |
| F5, F9                  | Adicionar um ou mais lembretes a evento ou tarefa             |
| F7, F10                 | Escolha de repetição e diálogo "só este / este e os próximos" |
| F8                      | Visão mensal completa                                         |
| F11                     | Navegação e filtro por lista                                  |
| F13                     | Caixa de entrada                                              |
| F14                     | Confirmação do que a IA interpretou antes de salvar           |
| F15                     | Resultados da busca                                           |
| F20                     | Gerar, listar e revogar tokens de API nas configurações       |
| Requisito "sem conexão" | Aviso quando não houver internet                              |
| Todas                   | Estados vazio, carregando e erro                              |

Essas telas são geradas aos poucos, na spec de cada issue com interface (ver [fabrica#42](https://github.com/ftenorio99/fabrica/issues/42)).

## Próximos passos

1. Atualizar o PRD com `/fabrica:prd` a partir da seção 2 ("Efeito no PRD").
2. Limpar o layout no Stitch: remover os itens descartados e trocar o conteúdo de exemplo.
3. Gerar as telas da seção 3 na spec de cada issue.
