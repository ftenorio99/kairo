import { describe, expect, it } from "vitest";

import { redactQueryParams } from "./redact";

describe("redactQueryParams", () => {
  it("troca os valores da linha params pela marca de omitidos e mantém a SQL", () => {
    const text =
      'Failed query: select * from "session" where "token" = $1\nparams: segredo-123';

    expect(redactQueryParams(text)).toBe(
      'Failed query: select * from "session" where "token" = $1\nparams: <omitidos>',
    );
  });

  it("redige a lista vazia", () => {
    expect(redactQueryParams("Failed query: select 1\nparams: ")).toBe(
      "Failed query: select 1\nparams: <omitidos>",
    );
  });

  it("redige cada ocorrência e mantém as linhas seguintes", () => {
    const stack = [
      "Error: Failed query: select $1",
      "params: segredo-1",
      "    at query (db.js:1:1)",
      "params: segredo-2,outro",
      "    at main (app.js:2:2)",
    ].join("\n");

    const redacted = redactQueryParams(stack);

    expect(redacted).not.toContain("segredo");
    expect(redacted).toBe(
      [
        "Error: Failed query: select $1",
        "params: <omitidos>",
        "    at query (db.js:1:1)",
        "params: <omitidos>",
        "    at main (app.js:2:2)",
      ].join("\n"),
    );
  });

  it("devolve igual um texto sem a linha params", () => {
    const text = "TypeError: falhou\n    at x (y.js:1:1)\nos params: ficam";

    expect(redactQueryParams(text)).toBe(text);
  });

  it("redige valores com quebra de linha até a stack ou o fim do texto", () => {
    const message =
      "Failed query: insert $1, $2\nparams: compra,linha1\nSEGREDO-NOTA\rSEGREDO-CR";
    const stack = `Error: ${message}\n    at query (db.js:1:1)\n    at main (app.js:2:2)`;

    expect(redactQueryParams(message)).toBe(
      "Failed query: insert $1, $2\nparams: <omitidos>",
    );
    expect(redactQueryParams(stack)).toBe(
      "Error: Failed query: insert $1, $2\nparams: <omitidos>\n    at query (db.js:1:1)\n    at main (app.js:2:2)",
    );
  });
});
