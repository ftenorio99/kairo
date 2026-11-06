// O erro de query do Drizzle (`DrizzleQueryError`) põe a SQL e os valores na
// mensagem, numa linha `params: …` (#60). A SQL usa `$1`, `$2`… e fica para o
// diagnóstico; os valores, que podem ser o token da sessão, nunca vão para o log.
const QUERY_PARAMS_LINE = /^params:.*$/gm;

export const REDACTED_PARAMS = "params: <omitidos>";

export function redactQueryParams(text: string): string {
  return text.replace(QUERY_PARAMS_LINE, REDACTED_PARAMS);
}
