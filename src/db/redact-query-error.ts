import { DrizzleQueryError } from "drizzle-orm/errors";

import { redactQueryParams } from "@/lib/log/redact";

// O Next imprime o erro que não foi tratado com o `console.error`, que usa o
// `util.inspect` do Node. Esse formato mostra a mensagem, a propriedade `params`
// e a `cause`, e por ali o token da sessão chegava ao log (#60, ADR 0008). Este
// gancho troca a apresentação do erro de query, também quando ele é a `cause` de
// outro erro: sai a `stack` sem os valores e a `cause`. A `message` e o
// comportamento do erro não mudam.
const INSPECT = Symbol.for("nodejs.util.inspect.custom");

type Inspect = (value: unknown, options?: object) => string;

function inspectQueryError(
  this: DrizzleQueryError,
  _depth: number,
  options: object,
  inspect: Inspect,
) {
  const text = redactQueryParams(this.stack ?? `${this.name}: ${this.message}`);
  if (this.cause === undefined) return text;
  const cause = inspect(this.cause, options).split("\n").join("\n  ");
  return `${text} {\n  [cause]: ${cause}\n}`;
}

Object.defineProperty(DrizzleQueryError.prototype, INSPECT, {
  value: inspectQueryError,
  configurable: true,
});
