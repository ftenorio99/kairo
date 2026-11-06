// @vitest-environment node
import { inspect } from "node:util";

import { DrizzleQueryError } from "drizzle-orm/errors";
import { describe, expect, it } from "vitest";

import "./redact-query-error";

function queryError() {
  return new DrizzleQueryError(
    'select * from "session" where "token" = $1',
    ["segredo-123"],
    new Error("connect ECONNREFUSED 127.0.0.1:5432"),
  );
}

describe("inspect do DrizzleQueryError", () => {
  it("mostra a SQL e a causa, sem os valores dos parâmetros", () => {
    const text = inspect(queryError());

    expect(text).not.toContain("segredo-123");
    expect(text).not.toMatch(/params: \[/);
    expect(text).toContain(
      'Failed query: select * from "session" where "token" = $1\nparams: <omitidos>',
    );
    expect(text).toContain("[cause]: Error: connect ECONNREFUSED");
  });

  it("também esconde os valores quando o erro é a causa de outro", () => {
    const wrapper = new Error("Failed to get session", { cause: queryError() });

    const text = inspect(wrapper);

    expect(text).not.toContain("segredo-123");
    expect(text).toContain("Failed to get session");
    expect(text).toContain("params: <omitidos>");
  });

  it("não muda a mensagem nem as propriedades do erro", () => {
    const error = queryError();

    expect(error.message).toContain("params: segredo-123");
    expect(error.params).toEqual(["segredo-123"]);
  });

  it("esconde também um valor com quebra de linha", () => {
    const error = new DrizzleQueryError(
      "insert $1",
      ["linha1\nSEGREDO-NOTA"],
      new Error("x"),
    );

    expect(inspect(error)).not.toContain("SEGREDO");
  });
});
