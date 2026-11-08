import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  deleteEvent,
  deleteEventOccurrence,
  getEvent,
  updateEvent,
  updateEventOccurrence,
} from "@/app/actions/events";
import { completeTask, reopenTask } from "@/app/actions/tasks";

import { AgendaItem } from "./agenda-item";
import { someEvent, someTask } from "./fixtures";

vi.mock("@/app/actions/tasks", () => ({
  completeTask: vi.fn(),
  reopenTask: vi.fn(),
}));
vi.mock("@/app/actions/events", () => ({
  createEvent: vi.fn(),
  updateEvent: vi.fn(),
  deleteEvent: vi.fn(),
  getEvent: vi.fn(),
  updateEventOccurrence: vi.fn(),
  deleteEventOccurrence: vi.fn(),
}));

const complete = vi.mocked(completeTask);
const reopen = vi.mocked(reopenTask);

function renderItem(item: Parameters<typeof AgendaItem>[0]["item"]) {
  return render(
    <ul>
      <AgendaItem item={item} />
    </ul>,
  );
}

describe("AgendaItem", () => {
  beforeEach(() => {
    complete.mockReset();
    reopen.mockReset();
  });

  it("mostra o rótulo, o título e o local de um evento, sem caixa", () => {
    renderItem({
      kind: "event",
      key: "event:e1:2026-11-10",
      event: someEvent({ location: "Rua A, 10" }),
      timeLabel: "a partir das 22:00",
    });

    expect(screen.getByText("a partir das 22:00")).toBeInTheDocument();
    expect(screen.getByText("Dentista")).toBeInTheDocument();
    expect(screen.getByText("Rua A, 10")).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("conclui uma tarefa aberta pela caixa", async () => {
    complete.mockResolvedValue({ ok: true, data: someTask() });
    renderItem({
      kind: "task",
      key: "task:t1:2026-11-10",
      task: someTask(),
      timeLabel: "09:30",
    });

    expect(screen.getByText("09:30")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Concluir Pagar a conta" }),
    );

    await waitFor(() => expect(complete).toHaveBeenCalledWith("t1"));
    expect(reopen).not.toHaveBeenCalled();
  });

  it("reabre uma tarefa concluída, que aparece tachada", async () => {
    reopen.mockResolvedValue({ ok: true, data: someTask() });
    renderItem({
      kind: "task",
      key: "task:t1:2026-11-10",
      task: someTask({ completedAt: new Date() }),
      timeLabel: null,
    });

    expect(screen.getByText("Pagar a conta")).toHaveClass("line-through");
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Reabrir Pagar a conta" }),
    );

    await waitFor(() => expect(reopen).toHaveBeenCalledWith("t1"));
  });

  it("mostra o erro da action como alerta", async () => {
    complete.mockResolvedValue({
      ok: false,
      errors: { id: ["Tarefa não encontrada."] },
    });
    renderItem({
      kind: "task",
      key: "task:t1:2026-11-10",
      task: someTask(),
      timeLabel: null,
    });

    fireEvent.click(screen.getByRole("checkbox"));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Tarefa não encontrada.",
    );
  });

  it("mostra a mensagem de falha quando a action lança", async () => {
    complete.mockRejectedValue(new Error("fora do ar"));
    renderItem({
      kind: "task",
      key: "task:t1:2026-11-10",
      task: someTask(),
      timeLabel: null,
    });

    fireEvent.click(screen.getByRole("checkbox"));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível salvar. Tente de novo.",
    );
  });
});

// SPEC-50, CA10: na lista "Itens do dia", os eventos ganham Editar e Excluir.
describe("AgendaItem editável", () => {
  const editable = { today: "2026-11-10", allDayTime: null };
  // Ocorrência de 17/11 de uma série semanal que começa em 03/11.
  const series = someEvent({
    repeat: "weekly",
    startDate: "2026-11-03",
    endDate: "2026-11-03",
  });
  const occurrence = someEvent({
    repeat: "weekly",
    startDate: "2026-11-17",
    endDate: "2026-11-17",
    occurrenceDate: "2026-11-17",
  });

  function renderEditable(event = occurrence) {
    return render(
      <ul>
        <AgendaItem
          item={{
            kind: "event",
            key: `event:${event.id}:${event.occurrenceDate}`,
            event,
            timeLabel: "09:00 – 10:00",
          }}
          editable={editable}
        />
      </ul>,
    );
  }

  function click(name: string) {
    fireEvent.click(screen.getByRole("button", { name }));
  }

  beforeEach(() => {
    vi.mocked(deleteEvent).mockReset();
    vi.mocked(deleteEventOccurrence).mockReset();
    vi.mocked(getEvent).mockReset();
    vi.mocked(updateEvent).mockReset();
    vi.mocked(updateEventOccurrence).mockReset();
  });

  it("sem editable, o evento não tem botões", () => {
    renderItem({
      kind: "event",
      key: "event:e1:2026-11-10",
      event: someEvent(),
      timeLabel: "09:00 – 10:00",
    });

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("evento que não repete edita como em /eventos", async () => {
    vi.mocked(updateEvent).mockResolvedValue({ ok: true, data: someEvent() });
    renderEditable(someEvent());

    click("Editar");
    expect(screen.queryByText("Editar qual?")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Título")).toHaveValue("Dentista");
    expect(screen.getByLabelText("Repetir")).toBeInTheDocument();
    click("Salvar");

    await waitFor(() =>
      expect(updateEvent).toHaveBeenCalledWith(
        expect.objectContaining({ id: "e1", title: "Dentista" }),
      ),
    );
    expect(updateEventOccurrence).not.toHaveBeenCalled();
  });

  it("evento que não repete pede a confirmação da exclusão", async () => {
    vi.mocked(deleteEvent).mockResolvedValue({ ok: true, data: someEvent() });
    renderEditable(someEvent());

    click("Excluir");
    click("Confirmar exclusão");

    await waitFor(() => expect(deleteEvent).toHaveBeenCalledWith("e1"));
  });

  it("evento recorrente pergunta qual editar, e Cancelar não chama nada", () => {
    renderEditable();

    click("Editar");
    const group = screen.getByRole("group", { name: "Editar qual?" });
    expect(group).toHaveTextContent("Só esteEste e os próximosTodosCancelar");
    click("Cancelar");

    expect(screen.queryByText("Editar qual?")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Editar" })).toBeInTheDocument();
    expect(getEvent).not.toHaveBeenCalled();
    expect(updateEventOccurrence).not.toHaveBeenCalled();
  });

  it("Só este abre o formulário sem Repetir, Até e Lembretes e salva a ocorrência", async () => {
    vi.mocked(updateEventOccurrence).mockResolvedValue({
      ok: true,
      data: occurrence,
    });
    renderEditable();

    click("Editar");
    click("Só este");
    expect(screen.getByLabelText("Data de início")).toHaveValue("2026-11-17");
    expect(screen.queryByLabelText("Repetir")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Até")).not.toBeInTheDocument();
    expect(screen.queryByText("Lembretes")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Título"), {
      target: { value: "Dentista remarcado" },
    });
    click("Salvar");

    await waitFor(() =>
      expect(updateEventOccurrence).toHaveBeenCalledWith({
        id: "e1",
        occurrenceDate: "2026-11-17",
        scope: "this",
        title: "Dentista remarcado",
        allDay: false,
        startDate: "2026-11-17",
        startTime: "09:00",
        endDate: "2026-11-17",
        endTime: "10:00",
        location: null,
        description: null,
      }),
    );
  });

  it("Este e os próximos abre com a repetição e salva a partir da ocorrência", async () => {
    vi.mocked(updateEventOccurrence).mockResolvedValue({
      ok: true,
      data: occurrence,
    });
    renderEditable();

    click("Editar");
    click("Este e os próximos");
    expect(screen.getByLabelText("Repetir")).toHaveValue("weekly");
    expect(screen.getByText("Lembretes")).toBeInTheDocument();
    click("Salvar");

    await waitFor(() =>
      expect(updateEventOccurrence).toHaveBeenCalledWith(
        expect.objectContaining({
          id: "e1",
          occurrenceDate: "2026-11-17",
          scope: "following",
          startDate: "2026-11-17",
          repeat: "weekly",
        }),
      ),
    );
  });

  it("Todos abre o formulário com os dados da série, lidos do servidor", async () => {
    vi.mocked(getEvent).mockResolvedValue({ ok: true, data: series });
    vi.mocked(updateEvent).mockResolvedValue({ ok: true, data: series });
    renderEditable();

    click("Editar");
    click("Todos");

    await waitFor(() =>
      expect(screen.getByLabelText("Data de início")).toHaveValue("2026-11-03"),
    );
    expect(getEvent).toHaveBeenCalledWith("e1");
    click("Salvar");
    await waitFor(() =>
      expect(updateEvent).toHaveBeenCalledWith(
        expect.objectContaining({ id: "e1", startDate: "2026-11-03" }),
      ),
    );
  });

  it("Excluir qual? exclui na hora, sem segunda confirmação", async () => {
    vi.mocked(deleteEventOccurrence).mockResolvedValue({
      ok: true,
      data: null,
    });
    renderEditable();

    click("Excluir");
    expect(screen.getByRole("group", { name: "Excluir qual?" })).toBeVisible();
    click("Este e os próximos");

    await waitFor(() =>
      expect(deleteEventOccurrence).toHaveBeenCalledWith({
        id: "e1",
        occurrenceDate: "2026-11-17",
        scope: "following",
      }),
    );
    expect(
      screen.queryByRole("button", { name: "Confirmar exclusão" }),
    ).not.toBeInTheDocument();
  });

  it("Todos na exclusão apaga a série", async () => {
    vi.mocked(deleteEvent).mockResolvedValue({ ok: true, data: series });
    renderEditable();

    click("Excluir");
    click("Todos");

    await waitFor(() => expect(deleteEvent).toHaveBeenCalledWith("e1"));
    expect(deleteEventOccurrence).not.toHaveBeenCalled();
  });

  it("mostra Ocorrência não encontrada como alerta no item", async () => {
    vi.mocked(deleteEventOccurrence).mockResolvedValue({
      ok: false,
      errors: { id: ["Ocorrência não encontrada."] },
    });
    renderEditable();

    click("Excluir");
    click("Só este");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Ocorrência não encontrada.",
    );
  });
});
