import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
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
  // Desmonta antes de limpar o body: o painel de atalhos fica num portal do body.
  cleanup();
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

// SPEC-135, CA3 a CA5.
describe("KeyboardShortcuts com S e L", () => {
  it("S leva a /semana, sem ?dia=, e não navega se já estiver lá", () => {
    at("/tarefas?lista=abc");
    expect(press("s")).toBe(true);
    expect(push).toHaveBeenCalledWith("/semana");

    push.mockClear();
    at("/semana?dia=2026-12-16");
    expect(press("S")).toBe(true);
    expect(push).toHaveBeenCalledWith("/semana");

    push.mockClear();
    at("/semana");
    press("s");
    expect(push).not.toHaveBeenCalled();
  });

  it("L leva a /tarefas, com todas as listas, e não navega se já estiver lá", () => {
    at("/?dia=2026-12-12");
    expect(press("l")).toBe(true);
    expect(push).toHaveBeenCalledWith("/tarefas");

    push.mockClear();
    at("/tarefas?lista=abc");
    expect(press("L")).toBe(true);
    expect(push).toHaveBeenCalledWith("/tarefas");

    push.mockClear();
    at("/tarefas");
    press("l");
    expect(push).not.toHaveBeenCalled();
  });

  it("S e L descartam um pedido de painel ou de foco pendente", () => {
    request("new-task");
    at("/mes");
    press("s");
    expect(getSnapshot()).toBeNull();

    request("search-focus");
    at("/semana");
    press("l");
    expect(getSnapshot()).toBeNull();

    // Mesmo sem navegar, o pedido pendente é descartado.
    request("new-task");
    at("/tarefas");
    press("L");
    expect(getSnapshot()).toBeNull();
  });

  it("só chamam preventDefault quando disparam", () => {
    at("/");
    document.body.innerHTML = "<input />";
    const input = document.querySelector("input")!;
    expect(press("s", {}, input)).toBe(false);
    expect(press("l", {}, input)).toBe(false);
    expect(press("s", { ctrlKey: true })).toBe(false);
    expect(press("l", { metaKey: true })).toBe(false);
    expect(press("S", { altKey: true })).toBe(false);
    expect(push).not.toHaveBeenCalled();

    // Já na tela de destino, a tecla é tratada, mesmo sem navegar.
    at("/semana");
    expect(press("s")).toBe(true);
    expect(push).not.toHaveBeenCalled();
  });

  it("não disparam com um diálogo ou a confirmação da captura aberta", () => {
    at("/");
    document.body.innerHTML =
      '<div role="dialog"><button>Salvar</button></div>';
    const button = document.querySelector("button")!;
    expect(press("s", {}, button)).toBe(false);
    expect(press("l", {}, button)).toBe(false);

    document.body.innerHTML =
      '<div role="group" data-shortcuts-blocked=""><button>Confirmar</button></div>';
    const confirm = document.querySelector("button")!;
    expect(press("S", {}, confirm)).toBe(false);
    expect(press("L", {}, confirm)).toBe(false);
    expect(push).not.toHaveBeenCalled();
  });
});

// SPEC-137, CA1 a CA6: o ? abre o painel "Atalhos de teclado".
describe("KeyboardShortcuts com ?", () => {
  function helpDialog() {
    return screen.queryByRole("dialog", { name: "Atalhos de teclado" });
  }

  it("com o painel fechado, não há diálogo e os outros atalhos seguem valendo", () => {
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    at("/semana");
    expect(press("t")).toBe(true);
    expect(push).toHaveBeenCalledWith("/");
  });

  it("o ? com Shift abre o painel sem navegar", async () => {
    at("/mes");
    expect(press("?", { shiftKey: true })).toBe(true);
    expect(
      await screen.findByRole("dialog", { name: "Atalhos de teclado" }),
    ).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe("/mes");
  });

  it("lista as 7 teclas, na ordem, cada uma numa moldura <kbd>", async () => {
    press("?", { shiftKey: true });
    const dialog = await screen.findByRole("dialog", {
      name: "Atalhos de teclado",
    });
    const rows = within(dialog).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      "NNova tarefa",
      "KBuscar",
      "TIr para Hoje",
      "MIr para o Mês",
      "SIr para a Semana",
      "LIr para as Tarefas",
      "EscFechar o painel aberto",
    ]);
    for (const row of rows) {
      expect(row.querySelector("kbd")).toHaveClass(
        "bg-muted",
        "border",
        "border-border",
        "font-mono",
      );
    }
    expect(dialog).not.toHaveTextContent("?");
  });

  it("com o painel aberto, nenhum outro atalho dispara", async () => {
    at("/semana");
    press("?", { shiftKey: true });
    const dialog = await screen.findByRole("dialog", {
      name: "Atalhos de teclado",
    });
    for (const key of ["n", "k", "t", "m", "s", "l"]) {
      expect(press(key, {}, dialog)).toBe(false);
    }
    expect(press("?", { shiftKey: true }, dialog)).toBe(false);
    expect(push).not.toHaveBeenCalled();
    expect(getSnapshot()).toBeNull();
  });

  it("Esc fecha o painel sem navegar", async () => {
    at("/tarefas");
    press("?", { shiftKey: true });
    const dialog = await screen.findByRole("dialog", {
      name: "Atalhos de teclado",
    });
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(helpDialog()).not.toBeInTheDocument());
    expect(push).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe("/tarefas");
  });

  it("não abre digitando num campo nem com Ctrl, ⌘ ou Alt", () => {
    document.body.insertAdjacentHTML("beforeend", "<input />");
    const input = document.querySelector("input")!;
    expect(press("?", { shiftKey: true }, input)).toBe(false);
    expect(press("?", { shiftKey: true, ctrlKey: true })).toBe(false);
    expect(press("?", { shiftKey: true, metaKey: true })).toBe(false);
    expect(press("?", { shiftKey: true, altKey: true })).toBe(false);
    expect(helpDialog()).not.toBeInTheDocument();
  });
});
