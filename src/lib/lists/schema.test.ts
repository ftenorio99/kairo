// @vitest-environment node
import { describe, expect, it } from "vitest";

import { fieldErrors } from "@/lib/tasks/schema";

import { createListInput, renameListInput } from "./schema";

describe("createListInput", () => {
  it("tira os espaços das pontas do nome", () => {
    expect(createListInput.parse({ name: "  Casa  " })).toEqual({
      name: "Casa",
    });
  });

  it("aceita nome com 50 caracteres", () => {
    expect(createListInput.safeParse({ name: "a".repeat(50) }).success).toBe(
      true,
    );
  });

  it.each([
    ["vazio", "", "Informe o nome da lista."],
    ["só com espaços", "   ", "Informe o nome da lista."],
    [
      "com 51 caracteres",
      "a".repeat(51),
      "O nome tem no máximo 50 caracteres.",
    ],
  ])("recusa nome %s", (_, name, message) => {
    const result = createListInput.safeParse({ name });
    expect(result.success).toBe(false);
    if (!result.success)
      expect(fieldErrors(result.error).name).toEqual([message]);
  });
});

describe("renameListInput", () => {
  it("exige o id e aplica as regras do nome", () => {
    expect(renameListInput.parse({ id: "l1", name: " Casa " })).toEqual({
      id: "l1",
      name: "Casa",
    });
    expect(renameListInput.safeParse({ name: "Casa" }).success).toBe(false);
    expect(renameListInput.safeParse({ id: "l1", name: "" }).success).toBe(
      false,
    );
  });
});
