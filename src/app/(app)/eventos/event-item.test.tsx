import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { deleteEvent, updateEvent } from "@/app/actions/events";
import type { CalendarEvent } from "@/lib/events/types";

import { SAVE_ERROR } from "./event-form";
import { EventItem } from "./event-item";

vi.mock("@/app/actions/events", () => ({
  createEvent: vi.fn(),
  updateEvent: vi.fn(),
  deleteEvent: vi.fn(),
}));

const update = vi.mocked(updateEvent);
const remove = vi.mocked(deleteEvent);

const TODAY = "2026-11-10";

const EVENT: CalendarEvent = {
  id: "e1",
  title: "Dentista",
  description: "Levar exames",
  location: "Rua A, 10",
  allDay: false,
  startDate: "2026-11-13",
  startTime: "09:00",
  endDate: "2026-11-13",
  endTime: "10:00",
  repeat: null,
  repeatUntil: null,
  occurrenceDate: "2026-11-13",
  reminders: [],
  createdAt: new Date("2026-11-01T10:00:00Z"),
  updatedAt: new Date("2026-11-01T10:00:00Z"),
};

function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

function renderItem(event = EVENT) {
  return render(
    <ul>
      <EventItem event={event} today={TODAY} />
    </ul>,
  );
}

describe("EventItem", () => {
  beforeEach(() => {
    update.mockReset();
    remove.mockReset();
  });

  it("mostra o título, o período, o local e a descrição", () => {
    renderItem();

    expect(screen.getByText("Dentista")).toHaveClass("font-medium");
    expect(screen.getByRole("listitem")).toHaveClass("group");
    const actions = screen
      .getByRole("listitem")
      .querySelector('[data-slot="event-actions"]');
    expect(actions).toHaveClass(
      "[@media(hover:hover)]:opacity-0",
      "[@media(hover:hover)]:group-hover:opacity-100",
      "[@media(hover:hover)]:group-focus-within:opacity-100",
    );
    expect(
      screen.getByText("sex., 13 de nov., 09:00–10:00"),
    ).toBeInTheDocument();
    expect(screen.getByText("Rua A, 10")).toBeInTheDocument();
    expect(screen.getByText("Levar exames")).toBeInTheDocument();

    for (const label of ["Editar", "Excluir"]) {
      const button = screen.getByRole("button", { name: label });
      expect(button).toHaveAttribute("aria-label", label);
      expect(button).toHaveAttribute("title", label);
      expect(button).toHaveTextContent("");
      expect(button.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    }
  });

  it("'Editar' abre o formulário preenchido e 'Salvar' volta à leitura", async () => {
    update.mockResolvedValue({ ok: true, data: EVENT });
    renderItem();

    click("Editar");
    expect(screen.getByLabelText("Título")).toHaveValue("Dentista");
    click("Salvar");

    await waitFor(() => expect(update).toHaveBeenCalled());
    expect(
      await screen.findByRole("button", { name: "Editar" }),
    ).toBeInTheDocument();
  });

  it("'Cancelar' na edição volta sem chamar a action", () => {
    renderItem();

    click("Editar");
    click("Cancelar");

    expect(screen.getByRole("button", { name: "Editar" })).toBeInTheDocument();
    expect(update).not.toHaveBeenCalled();
  });

  it("exclui só depois de 'Confirmar exclusão'", async () => {
    remove.mockResolvedValue({ ok: true, data: EVENT });
    renderItem();

    click("Excluir");
    expect(remove).not.toHaveBeenCalled();
    click("Confirmar exclusão");

    await waitFor(() => expect(remove).toHaveBeenCalledWith("e1"));
  });

  it("'Cancelar' na confirmação não exclui", () => {
    renderItem();

    click("Excluir");
    click("Cancelar");

    expect(remove).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Excluir" })).toBeInTheDocument();
  });

  it("mostra 'Evento não encontrado.' como alerta", async () => {
    remove.mockResolvedValue({
      ok: false,
      errors: { id: ["Evento não encontrado."] },
    });
    renderItem();

    click("Excluir");
    click("Confirmar exclusão");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Evento não encontrado.",
    );
  });

  it("mostra a mensagem de falha quando a action lança", async () => {
    remove.mockRejectedValue(new Error("fora do ar"));
    renderItem();

    click("Excluir");
    click("Confirmar exclusão");

    expect(await screen.findByRole("alert")).toHaveTextContent(SAVE_ERROR);
  });

  it("desabilita os botões enquanto a exclusão roda", async () => {
    remove.mockReturnValue(new Promise(() => {}));
    renderItem();

    click("Excluir");
    click("Confirmar exclusão");

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Confirmar exclusão" }),
      ).toBeDisabled(),
    );
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeDisabled();
  });
});

// SPEC-49, CA6: a série mostra a próxima ocorrência e o resumo da regra.
describe("EventItem de uma série", () => {
  it("mostra o período da ocorrência e o resumo", () => {
    renderItem({
      ...EVENT,
      repeat: "weekly",
      repeatUntil: "2026-12-20",
      occurrenceDate: "2026-11-20",
    });

    expect(
      screen.getByText("sex., 20 de nov., 09:00–10:00"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Repete toda semana, até 20/12/2026"),
    ).toBeInTheDocument();
  });

  it("um evento comum não tem resumo", () => {
    renderItem();
    expect(screen.queryByText(/^Repete/)).not.toBeInTheDocument();
  });
});

// SPEC-93, CA6 e CA8: a edição em /eventos acontece no painel.
describe("EventItem no painel", () => {
  beforeEach(() => {
    update.mockReset();
  });

  it('abre o painel "Editar evento", fecha ao salvar e devolve o foco', async () => {
    update.mockResolvedValue({ ok: true, data: EVENT });
    renderItem();

    click("Editar");
    const dialog = await screen.findByRole("dialog", { name: "Editar evento" });
    expect(within(dialog).getByLabelText("Título")).toHaveValue("Dentista");
    expect(
      within(screen.getByRole("listitem", { hidden: true })).queryByLabelText(
        "Título",
      ),
    ).not.toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Salvar" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Editar evento" }),
      ).not.toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Editar" })).toHaveFocus(),
    );
  });
});
