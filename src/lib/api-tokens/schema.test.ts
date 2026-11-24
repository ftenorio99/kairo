import { describe, expect, it } from "vitest";

import {
  NAME_REQUIRED,
  NAME_TOO_LONG,
  SCOPE_INVALID,
  createApiTokenInput,
} from "./schema";

function nameErrors(name: unknown) {
  const result = createApiTokenInput.safeParse({ name });
  return result.success
    ? []
    : result.error.issues.map((issue) => issue.message);
}

// SPEC-69, CA3: nome obrigatório, de 1 a 50 caracteres sem os espaços das pontas.
describe("createApiTokenInput", () => {
  it.each([[""], ["   "], [undefined]])("recusa o nome %j", (name) => {
    expect(nameErrors(name)).toEqual([NAME_REQUIRED]);
  });

  it("aceita 50 caracteres e recusa 51", () => {
    expect(nameErrors("a".repeat(50))).toEqual([]);
    expect(nameErrors("a".repeat(51))).toEqual([NAME_TOO_LONG]);
  });

  it("tira os espaços das pontas antes de contar", () => {
    const result = createApiTokenInput.parse({
      name: `  ${"a".repeat(50)}  `,
    });
    expect(result.name).toBe("a".repeat(50));
  });
});

// SPEC-121, CA2: escopo "read" por padrão, "read_complete" aceito, outros recusados no campo.
describe("createApiTokenInput: escopo", () => {
  it("usa read quando o escopo não vem", () => {
    expect(createApiTokenInput.parse({ name: "App" }).scope).toBe("read");
  });

  it.each(["read", "read_complete"])("aceita %s", (scope) => {
    expect(createApiTokenInput.parse({ name: "App", scope }).scope).toBe(scope);
  });

  it.each(["write", "", null])("recusa %j com erro no campo scope", (scope) => {
    const result = createApiTokenInput.safeParse({ name: "App", scope });
    expect(result.success).toBe(false);
    expect(result.error?.issues).toEqual([
      expect.objectContaining({ path: ["scope"], message: SCOPE_INVALID }),
    ]);
  });
});
