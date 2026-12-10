import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { clear, getSnapshot, request } from "@/lib/shortcuts/requests";

import { KeyboardShortcuts } from "./keyboard-shortcuts";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

function at(url: string) {
  window.history.replaceState(null, "", url);
}

// Devolve se o atalho foi tratado (preventDefault).
function press(key: string, init: KeyboardEventInit = {}, target?: Element) {
  return !fireEvent.keyDown(target ?? document.body, { key, ...init });
}

beforeEach(() => {
  push.mockClear();
  clear();
  render(<KeyboardShortcuts />);
});

afterEach(() => {
  document.body.innerHTML = "";
  at("/");
});

// SPEC-133, CA1 a CA4.
describe("KeyboardShortcuts", () => {
  it("N fora de /tarefas pede o painel e navega para /tarefas", () => {
    at("/mes");
    expect(press("n")).toBe(true);
    expect(getSnapshot()).toBe("new-task");
    expect(push).toHaveBeenCalledWith("/tarefas");
  });

  it("N em /tarefas?lista= pede o painel sem trocar de lista", () => {
    at("/tarefas?lista=abc");
    press("N");
    expect(getSnapshot()).toBe("new-task");
    expect(push).not.toHaveBeenCalled();
  });

  it("K leva à busca e, já nela, só pede o foco", () => {
    at("/tarefas");
    press("k");
    expect(getSnapshot()).toBe("search-focus");
    expect(push).toHaveBeenCalledWith("/busca");

    clear();
    push.mockClear();
    at("/busca?q=mercado");
    press("K");
    expect(getSnapshot()).toBe("search-focus");
    expect(push).not.toHaveBeenCalled();
  });

  it("T leva a / sem ?dia= e M leva a /mes, sem navegar se já estiver lá", () => {
    at("/?dia=2026-12-12");
    press("t");
    expect(push).toHaveBeenCalledWith("/");

    push.mockClear();
    at("/");
    press("t");
    expect(push).not.toHaveBeenCalled();

    at("/semana");
    press("m");
    expect(push).toHaveBeenCalledWith("/mes");

    push.mockClear();
    at("/mes");
    press("M");
    expect(push).not.toHaveBeenCalled();
  });

  it("T e M descartam um pedido de painel ou de foco pendente", () => {
    request("new-task");
    at("/semana");
    press("t");
    expect(getSnapshot()).toBeNull();
  });

  it("não dispara digitando num campo nem com Ctrl, ⌘ ou Alt", () => {
    at("/");
    document.body.innerHTML = "<input />";
    const input = document.querySelector("input")!;
    expect(press("m", {}, input)).toBe(false);
    expect(press("k", { ctrlKey: true })).toBe(false);
    expect(press("k", { metaKey: true })).toBe(false);
    expect(press("n", { altKey: true })).toBe(false);
    expect(push).not.toHaveBeenCalled();
    expect(getSnapshot()).toBeNull();
  });

  it("não dispara com um diálogo aberto", () => {
    at("/");
    document.body.innerHTML =
      '<div role="dialog"><button>Salvar</button></div>';
    expect(press("m", {}, document.querySelector("button")!)).toBe(false);
    expect(push).not.toHaveBeenCalled();
  });

  it("Esc e outras teclas não fazem nada", () => {
    at("/semana");
    for (const key of ["Escape", "a", "1", "Shift"]) {
      expect(press(key)).toBe(false);
    }
    expect(push).not.toHaveBeenCalled();
  });
});
