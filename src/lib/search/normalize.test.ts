import { describe, expect, it } from "vitest";

import { SEARCH_MAX, normalizeSearch, searchPattern } from "./normalize";

// SPEC-72, CA1.
describe("normalizeSearch", () => {
  it.each([
    ["  Reunião  ", "reuniao"],
    ["AÇÃO", "acao"],
    ["Pão de Açúcar", "pao de acucar"],
    ["reuniao", "reuniao"],
    // O mesmo texto em NFD (letra + acento combinante) vira o mesmo resultado.
    ["Reunião", "reuniao"],
  ])("normaliza %j para %j", (input, expected) => {
    expect(normalizeSearch(input)).toBe(expected);
  });

  it.each(["", "   ", "\t\n"])("devolve null para %j", (input) => {
    expect(normalizeSearch(input)).toBeNull();
  });

  it("ignora o que passa de 200 caracteres", () => {
    expect(normalizeSearch("a".repeat(SEARCH_MAX + 50))).toBe(
      "a".repeat(SEARCH_MAX),
    );
  });
});

describe("searchPattern", () => {
  it("escapa %, _ e a barra e põe % nas pontas", () => {
    expect(searchPattern("50%")).toBe("%50\\%%");
    expect(searchPattern("a_b")).toBe("%a\\_b%");
    expect(searchPattern("c\\d")).toBe("%c\\\\d%");
    expect(searchPattern("pao")).toBe("%pao%");
  });
});
