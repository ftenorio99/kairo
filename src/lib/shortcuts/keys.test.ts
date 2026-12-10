import { afterEach, describe, expect, it } from "vitest";

import {
  hasBlockingOverlay,
  isEditableTarget,
  SHORTCUT_HELP,
  shortcutFor,
  type ShortcutKeyEvent,
} from "./keys";

function keyEvent(
  key: string,
  overrides: Partial<ShortcutKeyEvent> = {},
): ShortcutKeyEvent {
  return {
    key,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    repeat: false,
    isComposing: false,
    defaultPrevented: false,
    target: document.body,
    ...overrides,
  };
}

function element(html: string, selector: string) {
  document.body.innerHTML = html;
  return document.querySelector(selector)!;
}

afterEach(() => {
  document.body.innerHTML = "";
});

// SPEC-133, CA4.
describe("shortcutFor", () => {
  it.each([
    ["n", "new-task"],
    ["N", "new-task"],
    ["k", "search"],
    ["K", "search"],
    ["t", "today"],
    ["T", "today"],
    ["m", "month"],
    ["M", "month"],
    // SPEC-135, CA1.
    ["s", "week"],
    ["S", "week"],
    ["l", "tasks"],
    ["L", "tasks"],
  ] as const)("a tecla %s vira %s, com e sem Caps Lock", (key, shortcut) => {
    expect(shortcutFor(keyEvent(key), false)).toBe(shortcut);
  });

  it.each(["input", "textarea", "select"])(
    "não dispara com o foco em %s",
    (tag) => {
      const target = element(`<${tag}></${tag}>`, tag);
      expect(shortcutFor(keyEvent("n", { target }), false)).toBeNull();
    },
  );

  it("não dispara com o foco em um elemento contenteditable ou dentro dele", () => {
    const editor = element(
      '<div contenteditable="true"><p>texto</p></div>',
      "div",
    );
    expect(shortcutFor(keyEvent("k", { target: editor }), false)).toBeNull();
    expect(
      shortcutFor(keyEvent("k", { target: editor.querySelector("p") }), false),
    ).toBeNull();
  });

  it("dispara em um botão ou link focado", () => {
    const button = element("<button>Concluir</button>", "button");
    expect(shortcutFor(keyEvent("t", { target: button }), false)).toBe("today");
  });

  it.each([
    ["Ctrl", { ctrlKey: true }],
    ["⌘", { metaKey: true }],
    ["Alt", { altKey: true }],
  ] as const)(
    "com %s pressionado, a tecla segue com o navegador",
    (_name, modifier) => {
      for (const key of ["k", "n", "t", "m"]) {
        expect(shortcutFor(keyEvent(key, modifier), false)).toBeNull();
      }
    },
  );

  it("ignora a repetição, a composição de texto e o evento já tratado", () => {
    expect(shortcutFor(keyEvent("n", { repeat: true }), false)).toBeNull();
    expect(shortcutFor(keyEvent("n", { isComposing: true }), false)).toBeNull();
    expect(
      shortcutFor(keyEvent("n", { defaultPrevented: true }), false),
    ).toBeNull();
  });

  it("não dispara com um diálogo ou a confirmação da captura aberta", () => {
    expect(shortcutFor(keyEvent("m"), true)).toBeNull();
  });

  it.each(["a", "A", "1", "Shift", "Escape", "Enter", " "])(
    "a tecla %s não é atalho",
    (key) => {
      expect(shortcutFor(keyEvent(key), false)).toBeNull();
    },
  );
});

// SPEC-135, CA2: S e L seguem as mesmas regras de bloqueio de N, K, T e M.
describe("shortcutFor com S e L", () => {
  const keys = ["s", "S", "l", "L"];

  it.each([
    ["Ctrl", { ctrlKey: true }],
    ["⌘", { metaKey: true }],
    ["Alt", { altKey: true }],
  ] as const)("com %s pressionado, não dispara", (_name, modifier) => {
    for (const key of keys) {
      expect(shortcutFor(keyEvent(key, modifier), false)).toBeNull();
    }
  });

  it.each(["input", "textarea", "select"])(
    "não dispara com o foco em %s",
    (tag) => {
      const target = element(`<${tag}></${tag}>`, tag);
      for (const key of keys) {
        expect(shortcutFor(keyEvent(key, { target }), false)).toBeNull();
      }
    },
  );

  it("não dispara com o foco em um elemento contenteditable ou dentro dele", () => {
    const editor = element(
      '<div contenteditable="true"><p>texto</p></div>',
      "div",
    );
    const paragraph = editor.querySelector("p");
    for (const key of keys) {
      expect(shortcutFor(keyEvent(key, { target: editor }), false)).toBeNull();
      expect(
        shortcutFor(keyEvent(key, { target: paragraph }), false),
      ).toBeNull();
    }
  });

  it("ignora a repetição, a composição de texto e o evento já tratado", () => {
    for (const key of keys) {
      expect(shortcutFor(keyEvent(key, { repeat: true }), false)).toBeNull();
      expect(
        shortcutFor(keyEvent(key, { isComposing: true }), false),
      ).toBeNull();
      expect(
        shortcutFor(keyEvent(key, { defaultPrevented: true }), false),
      ).toBeNull();
    }
  });

  it("não dispara com um diálogo ou a confirmação da captura aberta", () => {
    for (const key of keys) {
      expect(shortcutFor(keyEvent(key), true)).toBeNull();
    }
  });
});

// SPEC-137, CA1 e CA4: o "?" (com Shift) abre a lista de atalhos, com as mesmas regras de
// bloqueio dos outros atalhos.
describe("shortcutFor com ?", () => {
  // O "?" chega com Shift no ABNT2 e no americano; o Shift não faz parte do
  // ShortcutKeyEvent, mas fica no evento como no navegador.
  function help(overrides: Partial<ShortcutKeyEvent> = {}) {
    return Object.assign(keyEvent("?", overrides), { shiftKey: true });
  }

  it("o ? com Shift vira help", () => {
    expect(shortcutFor(help(), false)).toBe("help");
  });

  it.each(["input", "textarea", "select"])(
    "não dispara com o foco em %s",
    (tag) => {
      const target = element(`<${tag}></${tag}>`, tag);
      expect(shortcutFor(help({ target }), false)).toBeNull();
    },
  );

  it("não dispara com o foco em um elemento contenteditable ou dentro dele", () => {
    const editor = element(
      '<div contenteditable="true"><p>texto</p></div>',
      "div",
    );
    expect(shortcutFor(help({ target: editor }), false)).toBeNull();
    expect(
      shortcutFor(help({ target: editor.querySelector("p") }), false),
    ).toBeNull();
  });

  it.each([
    ["Ctrl", { ctrlKey: true }],
    ["⌘", { metaKey: true }],
    ["Alt", { altKey: true }],
    ["AltGr (Ctrl+Alt)", { ctrlKey: true, altKey: true }],
  ] as const)("com %s pressionado, não dispara", (_name, modifier) => {
    expect(shortcutFor(help(modifier), false)).toBeNull();
  });

  it("ignora a repetição, a composição de texto e o evento já tratado", () => {
    expect(shortcutFor(help({ repeat: true }), false)).toBeNull();
    expect(shortcutFor(help({ isComposing: true }), false)).toBeNull();
    expect(shortcutFor(help({ defaultPrevented: true }), false)).toBeNull();
  });

  it("não dispara com um diálogo ou a confirmação da captura aberta", () => {
    expect(shortcutFor(help(), true)).toBeNull();

    document.body.innerHTML = '<div role="dialog">Atalhos de teclado</div>';
    expect(shortcutFor(help(), hasBlockingOverlay(document))).toBeNull();

    document.body.innerHTML =
      '<div role="group" data-shortcuts-blocked="">Confirmar</div>';
    expect(shortcutFor(help(), hasBlockingOverlay(document))).toBeNull();
  });
});

// SPEC-137, CA2: as 7 linhas da lista, nesta ordem, sem o "?".
describe("SHORTCUT_HELP", () => {
  it("lista N, K, T, M, S, L e Esc com o que cada um faz", () => {
    expect(SHORTCUT_HELP).toEqual([
      { key: "N", label: "Nova tarefa" },
      { key: "K", label: "Buscar" },
      { key: "T", label: "Ir para Hoje" },
      { key: "M", label: "Ir para o Mês" },
      { key: "S", label: "Ir para a Semana" },
      { key: "L", label: "Ir para as Tarefas" },
      { key: "Esc", label: "Fechar o painel aberto" },
    ]);
    expect(SHORTCUT_HELP.map((row) => row.key)).not.toContain("?");
  });
});

describe("isEditableTarget", () => {
  it("só é campo editável quando se digita nele", () => {
    expect(isEditableTarget(null)).toBe(false);
    expect(isEditableTarget(document.body)).toBe(false);
    expect(isEditableTarget(element("<input />", "input"))).toBe(true);
    expect(
      isEditableTarget(element('<div contenteditable="false"></div>', "div")),
    ).toBe(false);
  });
});

describe("hasBlockingOverlay", () => {
  it("acha um diálogo aberto", () => {
    expect(hasBlockingOverlay(document)).toBe(false);
    document.body.innerHTML = '<div role="dialog">Nova tarefa</div>';
    expect(hasBlockingOverlay(document)).toBe(true);
  });

  it("acha a confirmação da captura rápida", () => {
    document.body.innerHTML =
      '<div role="group" data-shortcuts-blocked="">Confirmar</div>';
    expect(hasBlockingOverlay(document)).toBe(true);
  });
});
