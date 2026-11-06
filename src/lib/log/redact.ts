// O erro de query do Drizzle (`DrizzleQueryError`) põe a SQL e os valores na
// mensagem, numa linha `params: …` (#60). A SQL usa `$1`, `$2`… e fica para o
// diagnóstico; os valores, que podem ser o token da sessão, nunca vão para o log.
//
// Os valores são juntados sem escape, então um deles pode ter quebras de linha
// (a descrição de uma tarefa, por exemplo). Por isso a redação vai do `params:`
// até a primeira linha de stack (`    at …`) ou até o fim do texto, e não só até o
// fim da linha.
const QUERY_PARAMS = /^params:[\s\S]*?(?=\n\s+at |(?![\s\S]))/gm;

export const REDACTED_PARAMS = "params: <omitidos>";

export function redactQueryParams(text: string): string {
  return text.replace(QUERY_PARAMS, REDACTED_PARAMS);
}
