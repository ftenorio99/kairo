import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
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
      durationLabel: null,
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
            durationLabel: "1h",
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
      durationLabel: "1h",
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

// SPEC-93: coluna de horário e edição no painel.
describe("AgendaItem (SPEC-93)", () => {
  const editable = { today: "2026-11-10", allDayTime: null };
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
            timeLabel: "09:00–10:00",
            durationLabel: "1h",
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
    vi.mocked(updateEvent).mockReset();
    vi.mocked(updateEventOccurrence).mockReset();
  });

  it("CA1: o horário fica numa coluna fixa em mono, e o título começa na terceira coluna", () => {
    render(
      <ul>
        <AgendaItem
          item={{
            kind: "task",
            key: "task:t1",
            task: someTask({ title: "Com hora" }),
            timeLabel: "09:30",
          }}
        />
        <AgendaItem
          item={{
            kind: "task",
            key: "task:t2",
            task: someTask({ id: "t2", title: "Sem hora" }),
            timeLabel: null,
          }}
        />
      </ul>,
    );

    const [withTime, withoutTime] = screen.getAllByRole("listitem");
    for (const item of [withTime, withoutTime]) {
      expect(item).toHaveClass(
        "grid",
        "grid-cols-[1rem_minmax(0,1fr)]",
        "md:grid-cols-[12ch_1rem_minmax(0,1fr)]",
      );
      const time = item.firstElementChild;
      expect(time).toHaveAttribute("data-slot", "time-cell");
      expect(time).toHaveClass("font-mono", "tabular-nums");
      // O conteúdo é a última coluna, depois da caixa.
      expect(item.lastElementChild).toHaveTextContent(/hora$/);
    }
    expect(withTime.firstElementChild).toHaveTextContent("09:30");
    expect(withoutTime.firstElementChild).toBeEmptyDOMElement();
    expect(withoutTime.firstElementChild).toHaveClass("hidden", "md:block");
  });

  // SPEC-113, CA1 e CA2: reveal de ações no evento editável e ausência de time-cell em Atrasadas.
  it("SPEC-113 CA1: evento editável usa font-medium, group e revela ações no hover/foco", () => {
    renderEditable(someEvent());

    const item = screen.getByRole("listitem");
    expect(item).toHaveClass("group");
    expect(screen.getByText("Dentista")).toHaveClass("font-medium");
    const actions = item.querySelector('[data-slot="event-actions"]');
    expect(actions).toHaveClass(
      "[@media(hover:hover)]:opacity-0",
      "[@media(hover:hover)]:group-hover:opacity-100",
      "[@media(hover:hover)]:group-focus-within:opacity-100",
    );

    for (const label of ["Editar", "Excluir"]) {
      const button = screen.getByRole("button", { name: label });
      expect(button).toHaveAttribute("aria-label", label);
      expect(button).toHaveAttribute("title", label);
      expect(button).toHaveTextContent("");
      expect(button.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    }

    click("Excluir");
    const confirmActions = item.querySelector('[data-slot="event-actions"]');
    expect(confirmActions).not.toHaveClass("[@media(hover:hover)]:opacity-0");
    expect(
      screen.getByRole("button", { name: "Confirmar exclusão" }),
    ).toHaveTextContent("Confirmar exclusão");
  });

  it("SPEC-113 CA2: tarefa atrasada não renderiza coluna de horário", () => {
    render(
      <ul>
        <AgendaItem
          item={{
            kind: "task",
            key: "overdue:t1",
            task: someTask({ dueDate: "2026-11-06" }),
            timeLabel: null,
          }}
          now={{ today: "2026-11-10", nowTime: "12:00" }}
          overdue
        />
      </ul>,
    );

    const item = screen.getByRole("listitem");
    expect(item.querySelector('[data-slot="time-cell"]')).toBeNull();
    expect(item).toHaveClass("flex");
  });

  it("CA2: um rótulo longo quebra dentro da coluna", () => {
    renderItem({
      kind: "event",
      key: "event:e1:2026-11-10",
      event: someEvent(),
      timeLabel: "a partir das 09:00",
      durationLabel: null,
    });

    const time = screen.getByText("a partir das 09:00");
    expect(time).toHaveAttribute("data-slot", "time-cell");
    expect(time).toHaveClass("wrap-break-word");
    expect(time.nextElementSibling?.nextElementSibling).toHaveTextContent(
      "Dentista",
    );
  });

  it('CA6: evento que não repete abre o painel "Editar evento", e o item não vira formulário', async () => {
    renderEditable(someEvent());

    click("Editar");
    const dialog = await screen.findByRole("dialog", { name: "Editar evento" });
    expect(within(dialog).getByLabelText("Título")).toHaveValue("Dentista");
    const item = screen.getByRole("listitem", { hidden: true });
    expect(within(item).queryByLabelText("Título")).not.toBeInTheDocument();
  });

  it('CA7: "Editar qual?" fica no item, e "Só este" abre o painel com a ocorrência', async () => {
    vi.mocked(updateEventOccurrence).mockResolvedValue({
      ok: true,
      data: occurrence,
    });
    renderEditable();

    click("Editar");
    expect(
      within(screen.getByRole("listitem")).getByText("Editar qual?"),
    ).toBeInTheDocument();
    click("Só este");

    const dialog = await screen.findByRole("dialog", { name: "Editar evento" });
    expect(within(dialog).queryByLabelText("Repetir")).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Salvar" }));

    await waitFor(() =>
      expect(updateEventOccurrence).toHaveBeenCalledWith(
        expect.objectContaining({
          occurrenceDate: "2026-11-17",
          scope: "this",
        }),
      ),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Editar evento" }),
      ).not.toBeInTheDocument(),
    );
  });

  it('CA8: Cancelar fecha sem gravar e devolve o foco a "Editar"', async () => {
    renderEditable(someEvent());

    click("Editar");
    const dialog = await screen.findByRole("dialog", { name: "Editar evento" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));

    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Editar evento" }),
      ).not.toBeInTheDocument(),
    );
    expect(updateEvent).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Editar" })).toHaveFocus(),
    );
  });

  it("CA9: um erro ao salvar mantém o painel aberto, com o alerta", async () => {
    vi.mocked(updateEvent).mockResolvedValue({
      ok: false,
      errors: { id: ["Evento não encontrado."] },
    });
    renderEditable(someEvent());

    click("Editar");
    const dialog = await screen.findByRole("dialog", { name: "Editar evento" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Salvar" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Evento não encontrado.",
    );
    expect(
      screen.getByRole("dialog", { name: "Editar evento" }),
    ).toBeInTheDocument();
  });
});

// SPEC-142: duração do evento na célula de horário, depois do horário.
describe("AgendaItem com a duração (SPEC-142)", () => {
  const editable = { today: "2026-11-10", allDayTime: null };

  function durationOf(item: HTMLElement) {
    return item.querySelector('[data-slot="duration"]');
  }

  // O mesmo para o cartão editável (visão do dia, CA5) e o sem edição (semana, CA6).
  describe.each([
    ["CA5: na visão do dia (editável)", editable],
    ["CA6: na visão da semana (sem edição)", undefined],
  ])("%s", (_, editableProp) => {
    function renderEvent(
      event: ReturnType<typeof someEvent>,
      timeLabel: string,
      durationLabel: string | null,
    ) {
      render(
        <ul>
          <AgendaItem
            item={{
              kind: "event",
              key: `event:${event.id}:${event.occurrenceDate}`,
              event,
              timeLabel,
              durationLabel,
            }}
            editable={editableProp}
          />
        </ul>,
      );
      return screen.getByRole("listitem");
    }

    it("mostra a duração dentro da célula de horário, depois do horário", () => {
      const item = renderEvent(someEvent(), "09:00–10:00", "1h");

      const time = item.querySelector('[data-slot="time-cell"]')!;
      const duration = durationOf(item)!;
      expect(time).toContainElement(duration as HTMLElement);
      expect(time).toHaveTextContent(/^09:00–10:00 · Duração: 1h$/);
      expect(duration).toHaveTextContent("Duração: 1h");
      // "Duração: " só para leitores de tela; o ponto, só para quem vê.
      expect(within(duration as HTMLElement).getByText("Duração:")).toHaveClass(
        "sr-only",
      );
      expect(within(duration as HTMLElement).getByText("·")).toHaveAttribute(
        "aria-hidden",
        "true",
      );
    });

    it("mostra a duração total nos dias de um evento que passa da meia-noite", () => {
      const event = someEvent({
        startDate: "2026-11-10",
        startTime: "22:00",
        endDate: "2026-11-11",
        endTime: "02:00",
      });
      const item = renderEvent(event, "até as 02:00", "4h");

      expect(item.querySelector('[data-slot="time-cell"]')).toHaveTextContent(
        /^até as 02:00 · Duração: 4h$/,
      );
    });

    it("evento de dia inteiro mostra só Dia inteiro, sem o elemento de duração", () => {
      const event = someEvent({
        allDay: true,
        startTime: null,
        endTime: null,
      });
      const item = renderEvent(event, "Dia inteiro", null);

      expect(durationOf(item)).toBeNull();
      expect(item.querySelector('[data-slot="time-cell"]')).toHaveTextContent(
        /^Dia inteiro$/,
      );
      expect(screen.queryByText(/Duração/)).not.toBeInTheDocument();
    });
  });

  it("CA8: no computador a duração vai em bloco; no celular, na linha do horário com ·", () => {
    render(
      <ul>
        <AgendaItem
          item={{
            kind: "event",
            key: "event:e1:2026-11-10",
            event: someEvent(),
            timeLabel: "09:00–10:00",
            durationLabel: "1h",
          }}
        />
      </ul>,
    );

    const duration = durationOf(screen.getByRole("listitem"))!;
    expect(duration).toHaveClass("md:block");
    expect(within(duration as HTMLElement).getByText("·")).toHaveClass(
      "md:hidden",
    );
  });

  it("tarefas não mostram o elemento de duração", () => {
    render(
      <ul>
        <AgendaItem
          item={{
            kind: "task",
            key: "task:t1",
            task: someTask(),
            timeLabel: "09:30",
          }}
        />
      </ul>,
    );

    expect(durationOf(screen.getByRole("listitem"))).toBeNull();
    expect(screen.queryByText(/Duração/)).not.toBeInTheDocument();
  });
});

// #150: na lista "Itens do dia", só a tarefa vencida ganha o chip "Atrasada".
describe("AgendaItem e as vencidas (#150)", () => {
  const NOW = { today: "2026-11-10", nowTime: "10:00" };

  function renderTask(
    task: Parameters<typeof someTask>[0],
    now: typeof NOW | null = NOW,
  ) {
    return render(
      <ul>
        <AgendaItem
          item={{
            kind: "task",
            key: "task:t1",
            task: someTask(task),
            timeLabel: task?.dueTime ?? null,
          }}
          now={now ?? undefined}
        />
      </ul>,
    );
  }

  function chip() {
    return document.querySelector<HTMLElement>('[data-slot="due-chip"]');
  }

  it("CA7: a de hoje com a hora passada mostra o chip abaixo do título, na linha da coluna de horário", () => {
    renderTask({ dueTime: "09:30" });

    const item = screen.getByRole("listitem");
    expect(item.querySelector('[data-slot="time-cell"]')).toHaveTextContent(
      "09:30",
    );
    expect(chip()).toHaveAttribute("data-status", "overdue");
    expect(chip()).toHaveTextContent("Atrasada");
    expect(screen.getByText("Pagar a conta").nextElementSibling).toBe(chip());
  });

  it("CA8: a de um dia passado mostra o chip", () => {
    renderTask({ dueDate: "2026-11-08", dueTime: null });
    expect(chip()).toHaveTextContent("Atrasada");
  });

  it("CA9: a de hoje sem hora, a com hora por vir e a concluída ficam sem chip", () => {
    const { unmount } = renderTask({ dueTime: null });
    expect(chip()).toBeNull();
    unmount();

    const second = renderTask({ dueTime: "10:00" });
    expect(chip()).toBeNull();
    second.unmount();

    renderTask({ dueTime: "07:00", completedAt: new Date() });
    expect(chip()).toBeNull();
  });

  it("CA9: sem a hora de agora (semana), nenhuma tarefa ganha chip", () => {
    renderTask({ dueDate: "2026-11-08" }, null);
    expect(chip()).toBeNull();
  });
});
