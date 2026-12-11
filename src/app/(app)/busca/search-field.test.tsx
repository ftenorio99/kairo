import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { clear, getSnapshot, request } from "@/lib/shortcuts/requests";

import { SearchField } from "./search-field";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

function field() {
  return screen.getByRole<HTMLInputElement>("searchbox", {
    name: "Buscar tarefas e eventos",
  });
}

function clearButton() {
  return screen.queryByRole("button", { name: "Limpar busca" });
}

function type(value: string) {
  fireEvent.change(field(), { target: { value } });
}

afterEach(() => {
  clear();
  push.mockClear();
  window.history.replaceState(null, "", "/");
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

// #162: botão para limpar o campo.
describe("SearchField, limpar busca", () => {
  it("CA1: o botão só aparece enquanto o campo tem texto", () => {
    render(<SearchField defaultValue="" />);
    expect(clearButton()).not.toBeInTheDocument();
    type("m");
    expect(clearButton()).toBeInTheDocument();
    type("");
    expect(clearButton()).not.toBeInTheDocument();
  });

  it("CA2: com o texto vindo do ?q=, o botão já aparece", () => {
    render(<SearchField defaultValue="mercado" />);
    expect(clearButton()).toBeInTheDocument();
  });

  it("CA3: tocar no botão esvazia o campo, tira o botão e foca o campo", () => {
    render(<SearchField defaultValue="mercado" />);
    fireEvent.click(clearButton()!);
    expect(field()).toHaveValue("");
    expect(clearButton()).not.toBeInTheDocument();
    expect(field()).toHaveFocus();
  });

  it("o botão não é de envio do formulário", () => {
    render(<SearchField defaultValue="mercado" />);
    expect(clearButton()).toHaveAttribute("type", "button");
  });

  it("com ?q= na URL, limpar navega para /busca", () => {
    window.history.replaceState(null, "", "/busca?q=mercado");
    render(<SearchField defaultValue="mercado" />);
    fireEvent.click(clearButton()!);
    expect(push).toHaveBeenCalledExactlyOnceWith("/busca");
  });

  it("sem ?q= na URL, limpar não navega", () => {
    window.history.replaceState(null, "", "/busca");
    render(<SearchField defaultValue="" />);
    type("mercado");
    fireEvent.click(clearButton()!);
    expect(field()).toHaveValue("");
    expect(push).not.toHaveBeenCalled();
  });

  it("quando o ?q= muda, o campo mostra o texto novo", () => {
    const { rerender } = render(<SearchField defaultValue="mercado" />);
    type("rascunho");
    rerender(<SearchField defaultValue="feira" />);
    expect(field()).toHaveValue("feira");
    rerender(<SearchField defaultValue="" />);
    expect(field()).toHaveValue("");
  });

  it("o que foi digitado enquanto a tela atualiza não é apagado", () => {
    window.history.replaceState(null, "", "/busca?q=mercado");
    const { rerender } = render(<SearchField defaultValue="mercado" />);
    fireEvent.click(clearButton()!);
    type("fei");
    rerender(<SearchField defaultValue="" />);
    expect(field()).toHaveValue("fei");
  });
});
