import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { interpretCapture, type InterpretResult } from "@/app/actions/capture";
import { createEvent } from "@/app/actions/events";
import { createTask } from "@/app/actions/tasks";
import type { CalendarEvent } from "@/lib/events/types";
import { hasBlockingOverlay } from "@/lib/shortcuts/keys";
import type { ActionResult, Task } from "@/lib/tasks/types";

import {
  CAPTURE_ERROR,
  CAPTURE_FALLBACK,
  EVENT_CAPTURE_ERROR,
  EVENT_SAVED,
  QuickCapture,
  TASK_SAVED,
} from "./quick-capture";

vi.mock("@/app/actions/capture", () => ({ interpretCapture: vi.fn() }));
vi.mock("@/app/actions/tasks", () => ({ createTask: vi.fn() }));
vi.mock("@/app/actions/events", () => ({ createEvent: vi.fn() }));
vi.mock("@/lib/tasks/format", async (original) => ({
  ...(await original<typeof import("@/lib/tasks/format")>()),
  todayInSaoPaulo: () => "2026-11-10",
}));

const interpret = vi.mocked(interpretCapture);
const create = vi.mocked(createTask);
const createEv = vi.mocked(createEvent);

const TASK = { id: "t1" } as Task;
const EVENT = { id: "e1" } as CalendarEvent;
const taskSaved: ActionResult<Task> = { ok: true, data: TASK };
const eventSaved: ActionResult<CalendarEvent> = { ok: true, data: EVENT };

const EVENT_REPLY: InterpretResult = {
  ok: true,
  data: { kind: "event", title: "Dentista", date: "2026-11-11", time: "15:00" },
};
const TASK_REPLY: InterpretResult = {
  ok: true,
  data: { kind: "task", title: "Comprar pão", date: null, time: null },
};

function field() {
  return screen.getByRole("textbox", { name: "Captura rápida" });
}

function type(value: string) {
  fireEvent.change(field(), { target: { value } });
}

function submit() {
  fireEvent.submit(field().closest("form")!);
}

function panel() {
  return screen.queryByRole("group", { name: "Confirmar captura" });
}

async function openPanel(
  reply: InterpretResult,
  phrase = "dentista amanhã 15h",
) {
  interpret.mockResolvedValue(reply);
  render(<QuickCapture />);
  type(phrase);
  submit();
  const group = await screen.findByRole("group", { name: "Confirmar captura" });
  // Os botões ficam desabilitados até a transição terminar; aí o "Salvar" recebe o foco.
  await waitFor(() =>
    expect(within(group).getByRole("button", { name: "Salvar" })).toHaveFocus(),
  );
  return group;
}

beforeEach(() => {
  interpret.mockReset();
  create.mockReset();
  createEv.mockReset();
});

describe("QuickCapture", () => {
  // SPEC-71, CA3: a validação do título vale antes de chamar a IA.
  it.each([
    ["", "Informe o título."],
    ["   ", "Informe o título."],
    ["a".repeat(201), "O título tem no máximo 200 caracteres."],
  ])("não envia %j, mostra o erro e mantém o texto", async (value, message) => {
    render(<QuickCapture />);
    expect(field()).toHaveAttribute("placeholder", "Anotar uma tarefa…");

    type(value);
    submit();

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(interpret).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
    expect(field()).toHaveValue(value);
  });

  // SPEC-74, CA8.
  it("mostra Interpretando… e chama a interpretação uma vez com dois Enter", async () => {
    let resolve!: (value: InterpretResult) => void;
    interpret.mockReturnValue(new Promise((done) => (resolve = done)));
    render(<QuickCapture />);

    type("  dentista amanhã 15h ");
    submit();
    submit();

    const button = await screen.findByRole("button", {
      name: "Interpretando…",
    });
    expect(button).toBeDisabled();
    expect(interpret).toHaveBeenCalledTimes(1);
    expect(interpret).toHaveBeenCalledWith("dentista amanhã 15h");

    await act(async () => resolve(EVENT_REPLY));
    expect(screen.getByRole("button", { name: "Adicionar" })).toBeEnabled();
    expect(interpret).toHaveBeenCalledTimes(1);
  });

  it("abre o painel com o resultado, sem gravar nada", async () => {
    const group = await openPanel(EVENT_REPLY);

    expect(group).toHaveTextContent("Evento");
    expect(group).toHaveTextContent("Dentista");
    expect(group).toHaveTextContent("qua., 11 de nov., 15:00–16:00");
    expect(within(group).getByRole("button", { name: "Salvar" })).toHaveFocus();
    expect(create).not.toHaveBeenCalled();
    expect(createEv).not.toHaveBeenCalled();
  });

  it("Salvar grava o evento com início + 1 hora e limpa o campo", async () => {
    createEv.mockResolvedValue(eventSaved);
    const group = await openPanel(EVENT_REPLY);

    fireEvent.click(within(group).getByRole("button", { name: "Salvar" }));

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(EVENT_SAVED),
    );
    expect(createEv).toHaveBeenCalledWith({
      title: "Dentista",
      allDay: false,
      startDate: "2026-11-11",
      startTime: "15:00",
      endDate: "2026-11-11",
      endTime: "16:00",
    });
    expect(create).not.toHaveBeenCalled();
    expect(panel()).toBeNull();
    expect(field()).toHaveValue("");
    expect(field()).toHaveFocus();
  });

  it("Salvar grava a tarefa só com o título quando não há data", async () => {
    create.mockResolvedValue(taskSaved);
    const group = await openPanel(TASK_REPLY, "comprar pão");
    expect(group).toHaveTextContent("Tarefa");
    expect(group).toHaveTextContent("sem data");

    fireEvent.click(within(group).getByRole("button", { name: "Salvar" }));

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(TASK_SAVED),
    );
    expect(create).toHaveBeenCalledWith({ title: "Comprar pão" });
    expect(createEv).not.toHaveBeenCalled();
  });

  it("Salvar com falha mantém o painel e mostra o erro", async () => {
    createEv.mockResolvedValue({ ok: false, errors: {} });
    const group = await openPanel(EVENT_REPLY);

    fireEvent.click(within(group).getByRole("button", { name: "Salvar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      EVENT_CAPTURE_ERROR,
    );
    expect(panel()).not.toBeNull();
    expect(field()).toHaveValue("dentista amanhã 15h");
  });

  it("Cancelar fecha o painel sem gravar e mantém a frase", async () => {
    const group = await openPanel(EVENT_REPLY);

    fireEvent.click(within(group).getByRole("button", { name: "Cancelar" }));

    expect(panel()).toBeNull();
    expect(field()).toHaveValue("dentista amanhã 15h");
    expect(field()).toHaveFocus();
    expect(create).not.toHaveBeenCalled();
    expect(createEv).not.toHaveBeenCalled();
  });

  it("Esc no painel fecha sem gravar e mantém a frase", async () => {
    const group = await openPanel(EVENT_REPLY);

    fireEvent.keyDown(within(group).getByRole("button", { name: "Salvar" }), {
      key: "Escape",
    });

    expect(panel()).toBeNull();
    expect(field()).toHaveValue("dentista amanhã 15h");
    expect(createEv).not.toHaveBeenCalled();
  });

  // SPEC-133, CA4 (e): com a confirmação aberta, os atalhos de teclado não disparam.
  it("a confirmação aberta bloqueia os atalhos de teclado", async () => {
    render(<QuickCapture />);
    expect(hasBlockingOverlay(document)).toBe(false);
    cleanup();

    await openPanel(EVENT_REPLY);
    expect(hasBlockingOverlay(document)).toBe(true);
  });

  it("editar a frase fecha o painel", async () => {
    await openPanel(EVENT_REPLY);

    type("dentista amanhã 16h");

    expect(panel()).toBeNull();
    expect(createEv).not.toHaveBeenCalled();
  });

  // SPEC-74, CA9.
  it.each([
    ["{ ok: false }", () => interpret.mockResolvedValue({ ok: false })],
    ["um erro", () => interpret.mockRejectedValue(new Error("rede"))],
  ])(
    "com %s na interpretação, salva a frase como tarefa e avisa",
    async (_name, setup) => {
      setup();
      create.mockResolvedValue(taskSaved);
      render(<QuickCapture />);

      type("  comprar pão ");
      submit();

      await waitFor(() =>
        expect(screen.getByRole("status")).toHaveTextContent(CAPTURE_FALLBACK),
      );
      expect(create).toHaveBeenCalledWith({ title: "comprar pão" });
      expect(panel()).toBeNull();
      expect(field()).toHaveValue("");
      expect(field()).toHaveFocus();
    },
  );

  it.each([
    ["recusa", () => create.mockResolvedValue({ ok: false, errors: {} })],
    ["lança um erro", () => create.mockRejectedValue(new Error("rede"))],
  ])(
    "se a gravação de volta %s, mostra o erro da F13 e mantém a frase",
    async (_name, setup) => {
      interpret.mockResolvedValue({ ok: false });
      setup();
      render(<QuickCapture />);

      type("comprar pão");
      submit();

      expect(await screen.findByRole("alert")).toHaveTextContent(CAPTURE_ERROR);
      expect(field()).toHaveValue("comprar pão");
      expect(screen.getByRole("status")).toHaveTextContent("");
    },
  );
});

// SPEC curta da #94: a captura segue a identidade de folha de dados do docs/design.md.
describe("QuickCapture no visual de folha de dados", () => {
  // CA1 (SPEC-94 + SPEC-114): sem contorno lateral/superior em repouso, com fio inferior
  // discreto e padding alinhado ao <main>.
  it("o campo tem fio inferior discreto em repouso e contorno completo no foco", () => {
    render(<QuickCapture />);

    expect(field()).toHaveClass(
      "border-transparent",
      "border-b-border",
      "focus-visible:border-ring",
      "aria-invalid:border-destructive",
    );
    expect(field()).not.toHaveClass("border-input");
    expect(field().closest("form")).toHaveClass("px-4", "md:px-8");
  });

  // CA2: o bloco de confirmação tem o fio em --rule, e a data e a hora vêm em mono.
  it("o bloco de confirmação tem o fio em --rule e a data em font-mono", async () => {
    const group = await openPanel(EVENT_REPLY);

    expect(group).toHaveClass("border", "border-rule", "bg-card");
    expect(group).not.toHaveClass("rounded", "shadow");
    expect(within(group).getByText("Evento")).toHaveClass("font-medium");
    expect(
      within(group).getByText("qua., 11 de nov., 15:00–16:00"),
    ).toHaveClass("font-mono");
  });

  // CA3: o erro fica abaixo do campo, ligado a ele, e o status continua anunciado.
  it("liga o erro ao campo e mantém o status", async () => {
    render(<QuickCapture />);
    expect(screen.getByRole("status")).toBeInTheDocument();

    type("");
    submit();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveClass("text-destructive");
    expect(field()).toHaveAttribute("aria-invalid", "true");
    expect(field()).toHaveAttribute("aria-describedby", alert.id);
    expect(
      field().compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});
