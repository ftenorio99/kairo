import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { clear, getSnapshot, request } from "@/lib/shortcuts/requests";

import { SearchField } from "./search-field";

function field() {
  return screen.getByRole<HTMLInputElement>("searchbox", {
    name: "Buscar tarefas e eventos",
  });
}

afterEach(() => {
  clear();
});

// SPEC-133, CA2.
describe("SearchField", () => {
  it("entrar pela navegação não põe o foco no campo", () => {
    render(<SearchField defaultValue="" />);
    expect(field()).not.toHaveFocus();
  });

  it("chegando pelo atalho K, foca o campo ao montar e atende o pedido", () => {
    request("search-focus");
    render(<SearchField defaultValue="" />);
    expect(field()).toHaveFocus();
    expect(getSnapshot()).toBeNull();
  });

  it("já na busca, o atalho foca o campo e seleciona o texto", () => {
    render(<SearchField defaultValue="mercado" />);
    act(() => request("search-focus"));
    const input = field();
    expect(input).toHaveFocus();
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe("mercado".length);
  });

  it("ignora o pedido do painel Nova tarefa", () => {
    render(<SearchField defaultValue="" />);
    act(() => request("new-task"));
    expect(field()).not.toHaveFocus();
    expect(getSnapshot()).toBe("new-task");
  });
});
