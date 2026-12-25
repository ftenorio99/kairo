# ADR 0017: Interpretação de frases com o OpenRouter (F14)

**Status:** substituído em parte pelo [ADR 0025](0025-interpretacao-de-frases-com-a-api-da-claude.md) (provedor, configuração e cálculo do custo) · **Data:** 2026-11-10 · **Origem:** issue #74

## Contexto

A F14 do PRD interpreta frases da captura rápida ("dentista amanhã 15h") com um modelo de linguagem via API. O PRD deixou provedor, modelo e teto de custo nas perguntas em aberto, com a "preferência pelo OpenRouter da fábrica", e pede que só o texto digitado seja enviado, com teto de custo mensal e volta para a captura normal se a IA falhar. Na triagem da #74, o usuário fixou o teto em US$ 1 por mês. O app roda em Docker no Hetzner (ADR 0007), com a configuração por variáveis de ambiente lidas em tempo de execução, como as chaves VAPID (ADR 0010).

## Decisão

- **Provedor:** OpenRouter, pelo `POST <base>/chat/completions` com `response_format` `json_schema` estrito. A chamada sai só do servidor, nunca do navegador.
- **Configuração:** `OPENROUTER_API_KEY` (sem ela, a interpretação fica desligada e a captura salva só a tarefa), `OPENROUTER_MODEL` (padrão `deepseek/deepseek-v4.1-flash-1017`) e `OPENROUTER_BASE_URL` (padrão `https://openrouter.ai/api/v1`, trocada só pelos testes). A chave fica fora do repositório, e o `.env.example` a traz vazia.
- **Dados enviados:** só a frase digitada e a data de hoje em America/Sao_Paulo. Nada da conta (listas, tarefas, eventos) vai para o provedor.
- **Teto de custo:** US$ 1 por mês do calendário em America/Sao_Paulo, para o servidor todo. Cada resposta registra o `usage.cost` numa tabela `ai_usage`, e com o gasto do mês em US$ 1 ou mais as chamadas param até o mês seguinte.
- **Falha:** erro, demora acima de 8 segundos, resposta inválida, chave ausente ou teto atingido levam à captura da F13. A resposta do modelo é validada como qualquer entrada externa.
- **Testes:** nenhum teste automático chama a API real. O e2e aponta `OPENROUTER_BASE_URL` para um servidor simulado.

## Alternativas consideradas

| Alternativa                                  | Por que não                                                                                         |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| API de um provedor só, direto                | Prende o app a um modelo, e trocar de modelo vira mudança de código. Não traz o custo pronto.       |
| Modelo local no servidor                     | O servidor do Hetzner não tem GPU, e um modelo na CPU é lento para uma captura que deve ser rápida. |
| Estimar o custo pelos tokens, com preço fixo | Fica errado quando o modelo ou o preço muda. O OpenRouter já devolve o custo de cada chamada.       |
| Teto por variável de ambiente                | Sem pedido do usuário. O valor é uma constante e muda num PR, se for preciso.                       |

## Consequências

- Outra funcionalidade com IA usa o mesmo cliente, a mesma chave e o mesmo teto, contando na mesma tabela `ai_usage`.
- O ambiente de produção precisa da `OPENROUTER_API_KEY` para a F14 funcionar. Sem ela, nada quebra: a captura só não interpreta.
- A resposta do modelo é sempre revalidada no servidor, mesmo com o `strict` do provedor.
- A privacidade depende do provedor e do modelo escolhidos: trocar o `OPENROUTER_MODEL` também troca quem recebe as frases.
