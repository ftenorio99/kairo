# ADR 0025: Interpretação de frases com a API da Claude (F14)

**Status:** aceito · **Data:** 2026-12-25 · **Origem:** issue #229 · **Substitui:** o ADR 0017 no provedor, na configuração e no cálculo do custo

## Contexto

O ADR 0017 escolheu o OpenRouter para interpretar as frases da captura rápida, com crédito comprado à parte. O plano Max do usuário passou a incluir US$ 100 por mês de crédito de API da Claude, que [vale para aplicativos próprios](https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers), e ele quer usar esse crédito no lugar do OpenRouter.

## Decisão

- **Provedor:** API da Claude, pelo SDK oficial (`@anthropic-ai/sdk`), com o esquema JSON em `output_config.format`. A chamada continua saindo só do servidor.
- **Modelo:** `claude-haiku-5-5`, o mais barato da família, com esforço `low`, porque a frase é curta e quem digitou está esperando.
- **Configuração:** só `CLAUDE_API_KEY` (sem ela, a interpretação fica desligada). `CLAUDE_BASE_URL` existe para os testes. O nome não é `ANTHROPIC_API_KEY` porque o Claude Code lê essa variável e passaria a cobrar o uso dele na chave.
- **Custo:** a API não devolve o valor em dólares, então ele sai dos tokens da resposta vezes o preço do modelo, que fica no código ao lado do nome do modelo. Sem contagem válida, vale o valor de segurança de US$ 0,01.
- **Falha:** recusa e resposta cortada também levam à captura da F13. O SDK não tenta de novo.
- **O que continua do ADR 0017:** dados enviados (só a frase e a data), teto de US$ 1 por mês, limite de 8 segundos, validação da resposta e nenhum teste contra a API real.

## Alternativas consideradas

| Alternativa                            | Por que não                                                                                       |
| -------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Manter o OpenRouter                    | Funciona, mas é um gasto à parte, com o crédito do plano sem uso.                                 |
| Camada da Claude compatível com OpenAI | A própria documentação não a recomenda para produção.                                             |
| Agente no T3 Code                      | O webhook só confirma o início da tarefa, sem a resposta, e o T3 Code roda na máquina do usuário. |
| Modelo por variável de ambiente        | O preço faz parte da conta do teto: trocar o modelo sem trocar o preço deixaria o gasto errado.   |

## Consequências

- Trocar de modelo, ou uma mudança de preço, exige um PR, com o modelo e o preço juntos.
- As frases passam a ir para a Anthropic, e não mais para o provedor escolhido pelo OpenRouter.
- O ambiente de produção precisa da `CLAUDE_API_KEY`. Sem ela, nada quebra: a captura só não interpreta. As variáveis `OPENROUTER_*` podem sair do `.env` do servidor.
- O crédito do plano não acumula, e sem crédito nem saldo a API recusa a chamada: a captura volta à F13.
