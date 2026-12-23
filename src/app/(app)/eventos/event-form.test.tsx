import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  createEvent,
  updateEvent,
  updateEventOccurrence,
} from "@/app/actions/events";
import type { ActionResult, CalendarEvent } from "@/lib/events/types";

import { EventForm, SAVE_ERROR } from "./event-form";

vi.mock("@/app/actions/events", () => ({
  createEvent: vi.fn(),
  updateEvent: vi.fn(),
  updateEventOccurrence: vi.fn(),
}));

const create = vi.mocked(createEvent);
const update = vi.mocked(updateEvent);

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

const success: ActionResult<CalendarEvent> = { ok: true, data: EVENT };

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

function allDayBox() {
  return screen.getByRole("checkbox", { name: "Dia inteiro" });
}

describe("EventForm na criação", () => {
  beforeEach(() => {
    create.mockReset();
    update.mockReset();
  });

  it("começa com as datas de hoje e esconde local e descrição", () => {
    render(<EventForm mode="create" today={TODAY} />);

    expect(screen.getByLabelText("Data de início")).toHaveValue(TODAY);
    expect(screen.getByLabelText("Data de fim")).toHaveValue(TODAY);
    expect(screen.queryByLabelText("Local")).not.toBeInTheDocument();
    expect(allDayBox()).not.toBeChecked();
  });

  it("envia um evento com hora, com todos os campos", async () => {
    create.mockResolvedValue(success);
    render(<EventForm mode="create" today={TODAY} />);

    type("Título", "Dentista");
    type("Data de início", "2026-11-13");
    type("Hora de início", "09:00");
    type("Hora de fim", "09:45");
    click("Mais detalhes");
    type("Local", "  Rua A, 10  ");
    click("Adicionar");

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith({
        title: "Dentista",
        allDay: false,
        startDate: "2026-11-13",
        startTime: "09:00",
        endDate: "2026-11-13",
        endTime: "09:45",
        repeat: null,
        repeatUntil: null,
        location: "Rua A, 10",
        description: null,
        reminders: [],
      }),
    );
  });

  it("com 'Dia inteiro', esconde as horas e as manda como null", async () => {
    create.mockResolvedValue(success);
    render(<EventForm mode="create" today={TODAY} />);

    type("Título", "Viagem");
    type("Hora de início", "09:00");
    fireEvent.click(allDayBox());

    expect(screen.queryByLabelText("Hora de início")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Hora de fim")).not.toBeInTheDocument();

    type("Data de fim", "2026-11-12");
    click("Adicionar");

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          allDay: true,
          startDate: TODAY,
          startTime: null,
          endDate: "2026-11-12",
          endTime: null,
        }),
      ),
    );
  });

  it("desmarcar 'Dia inteiro' mostra as horas de novo, vazias", () => {
    render(<EventForm mode="create" today={TODAY} />);

    type("Hora de início", "09:00");
    fireEvent.click(allDayBox());
    fireEvent.click(allDayBox());

    expect(screen.getByLabelText("Hora de início")).toHaveValue("");
    expect(screen.getByLabelText("Hora de fim")).toHaveValue("");
  });

  it("preenche a hora de fim com o início + 1 hora", () => {
    render(<EventForm mode="create" today={TODAY} />);

    type("Hora de início", "09:15");

    expect(screen.getByLabelText("Hora de fim")).toHaveValue("10:15");
    expect(screen.getByLabelText("Data de fim")).toHaveValue(TODAY);
  });

  it("avança a data de fim quando o início + 1 hora passa da meia-noite", () => {
    render(<EventForm mode="create" today={TODAY} />);

    type("Hora de início", "23:30");

    expect(screen.getByLabelText("Hora de fim")).toHaveValue("00:30");
    expect(screen.getByLabelText("Data de fim")).toHaveValue("2026-11-11");
  });

  it("não sobrescreve um fim que já vem depois do início", () => {
    render(<EventForm mode="create" today={TODAY} />);

    type("Hora de início", "09:00");
    type("Hora de fim", "12:00");
    type("Hora de início", "10:00");

    expect(screen.getByLabelText("Hora de fim")).toHaveValue("12:00");
  });

  it("refaz o fim quando o novo início passa dele", () => {
    render(<EventForm mode="create" today={TODAY} />);

    type("Hora de início", "09:00");
    type("Hora de início", "14:00");

    expect(screen.getByLabelText("Hora de fim")).toHaveValue("15:00");
  });

  it("leva a data de fim junto quando o início passa dela", () => {
    render(<EventForm mode="create" today={TODAY} />);

    type("Data de início", "2026-11-20");
    expect(screen.getByLabelText("Data de fim")).toHaveValue("2026-11-20");

    type("Data de fim", "2026-11-22");
    type("Data de início", "2026-11-21");
    expect(screen.getByLabelText("Data de fim")).toHaveValue("2026-11-22");
  });

  it("mostra os erros por campo e mantém o que foi digitado", async () => {
    create.mockResolvedValue({
      ok: false,
      errors: {
        title: ["Informe o título."],
        endTime: ["O fim precisa ser depois do início."],
      },
    });
    render(<EventForm mode="create" today={TODAY} />);

    type("Hora de início", "09:00");
    click("Adicionar");

    const endTime = screen.getByLabelText("Hora de fim");
    await waitFor(() =>
      expect(endTime).toHaveAttribute("aria-invalid", "true"),
    );
    expect(endTime).toHaveAccessibleDescription(
      "O fim precisa ser depois do início.",
    );
    expect(screen.getByLabelText("Título")).toHaveAccessibleDescription(
      "Informe o título.",
    );
    expect(screen.getByLabelText("Hora de início")).toHaveValue("09:00");
  });

  it("tira o erro do campo ao corrigi-lo e mantém o erro dos outros campos", async () => {
    create.mockResolvedValue({
      ok: false,
      errors: {
        title: ["Informe o título."],
        endTime: ["O fim precisa ser depois do início."],
      },
    });
    render(<EventForm mode="create" today={TODAY} />);

    click("Adicionar");
    const title = screen.getByLabelText("Título");
    const endTime = screen.getByLabelText("Hora de fim");
    await waitFor(() =>
      expect(endTime).toHaveAttribute("aria-invalid", "true"),
    );
    expect(title).toHaveAttribute("aria-invalid", "true");

    type("Título", "Dentista");
    expect(title).not.toHaveAttribute("aria-invalid");
    expect(title).not.toHaveAccessibleDescription("Informe o título.");
    expect(endTime).toHaveAttribute("aria-invalid", "true");

    type("Hora de fim", "10:00");
    expect(endTime).not.toHaveAttribute("aria-invalid");
    expect(endTime).not.toHaveAccessibleDescription(
      "O fim precisa ser depois do início.",
    );
  });

  it("abre os detalhes quando o erro é do local", async () => {
    create.mockResolvedValue({
      ok: false,
      errors: { location: ["O local tem no máximo 500 caracteres."] },
    });
    render(<EventForm mode="create" today={TODAY} />);

    click("Adicionar");

    await waitFor(() =>
      expect(screen.getByLabelText("Local")).toHaveAccessibleDescription(
        "O local tem no máximo 500 caracteres.",
      ),
    );
  });

  it("limpa o formulário e devolve o foco ao título depois de criar", async () => {
    create.mockResolvedValue(success);
    render(<EventForm mode="create" today={TODAY} />);

    type("Título", "Dentista");
    type("Data de início", "2026-11-13");
    type("Hora de início", "09:00");
    click("Adicionar");

    const title = screen.getByLabelText("Título");
    await waitFor(() => expect(title).toHaveValue(""));
    expect(title).toHaveFocus();
    expect(screen.getByLabelText("Data de início")).toHaveValue(TODAY);
    expect(screen.getByLabelText("Hora de início")).toHaveValue("");
  });

  it("mostra a mensagem de falha quando a action lança", async () => {
    create.mockRejectedValue(new Error("fora do ar"));
    render(<EventForm mode="create" today={TODAY} />);

    type("Título", "Dentista");
    click("Adicionar");

    expect(await screen.findByRole("alert")).toHaveTextContent(SAVE_ERROR);
    expect(screen.getByLabelText("Título")).toHaveValue("Dentista");
  });

  it("desabilita os botões enquanto a action roda", async () => {
    let resolve!: (value: ActionResult<CalendarEvent>) => void;
    create.mockReturnValue(new Promise((done) => (resolve = done)));
    render(<EventForm mode="create" today={TODAY} />);

    click("Adicionar");

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Adicionar" })).toBeDisabled(),
    );
    resolve(success);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Adicionar" })).toBeEnabled(),
    );
  });
});

describe("EventForm na edição", () => {
  beforeEach(() => {
    create.mockReset();
    update.mockReset();
  });

  it("vem preenchido e manda updateEvent com o id e todos os campos", async () => {
    update.mockResolvedValue(success);
    const onDone = vi.fn();
    render(
      <EventForm mode="edit" event={EVENT} today={TODAY} onDone={onDone} />,
    );

    expect(screen.getByLabelText("Título")).toHaveValue("Dentista");
    expect(screen.getByLabelText("Local")).toHaveValue("Rua A, 10");
    type("Título", "Médico");
    click("Salvar");

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({
        id: "e1",
        title: "Médico",
        allDay: false,
        startDate: "2026-11-13",
        startTime: "09:00",
        endDate: "2026-11-13",
        endTime: "10:00",
        repeat: null,
        repeatUntil: null,
        location: "Rua A, 10",
        description: "Levar exames",
        reminders: [],
      }),
    );
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(create).not.toHaveBeenCalled();
  });

  it("vem com 'Dia inteiro' marcado num evento sem hora", () => {
    render(
      <EventForm
        mode="edit"
        event={{ ...EVENT, allDay: true, startTime: null, endTime: null }}
        today={TODAY}
      />,
    );

    expect(allDayBox()).toBeChecked();
    expect(screen.queryByLabelText("Hora de início")).not.toBeInTheDocument();
  });

  it("'Cancelar' chama onCancel sem chamar a action", () => {
    const onCancel = vi.fn();
    render(
      <EventForm mode="edit" event={EVENT} today={TODAY} onCancel={onCancel} />,
    );

    click("Cancelar");

    expect(onCancel).toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });
});

// SPEC-26, CA12, e SPEC-27, CA4: a lista de lembretes do evento.
describe("EventForm com lembretes", () => {
  beforeEach(() => {
    create.mockReset();
    update.mockReset();
  });

  function addReminder() {
    click("Adicionar lembrete");
  }

  it("evento novo vem sem lembretes e manda os escolhidos, em ordem de disparo", async () => {
    create.mockResolvedValue(success);
    render(<EventForm mode="create" today={TODAY} />);

    expect(screen.queryByLabelText("Lembrete 1")).not.toBeInTheDocument();
    type("Título", "Dentista");
    type("Hora de início", "09:00");
    addReminder();
    type("Lembrete 1", "15");
    // O segundo começa na primeira antecedência livre ("Na hora") e vai para o fim.
    addReminder();
    expect(screen.getByLabelText("Lembrete 2")).toHaveValue("0");
    type("Lembrete 1", "1440");
    click("Adicionar");

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({ reminders: [1440, 0] }),
      ),
    );
    // Depois de criar, a lista volta vazia.
    await waitFor(() =>
      expect(screen.queryByLabelText("Lembrete 1")).not.toBeInTheDocument(),
    );
  });

  it("trocar para dia inteiro esvazia a lista e oferece só o dia anterior", async () => {
    create.mockResolvedValue(success);
    render(<EventForm mode="create" today={TODAY} allDayTime="20:00" />);

    type("Título", "Feriado");
    addReminder();
    addReminder();
    fireEvent.click(allDayBox());

    expect(screen.queryByLabelText("Lembrete 1")).not.toBeInTheDocument();
    addReminder();
    expect(screen.getByLabelText("Lembrete 1")).toHaveValue("day-before");
    expect(
      screen.queryByRole("button", { name: "Adicionar lembrete" }),
    ).not.toBeInTheDocument();
    click("Adicionar");

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({ allDay: true, reminders: ["day-before"] }),
      ),
    );
  });

  it("dia inteiro sem horário nos Ajustes mostra o link e não deixa adicionar", () => {
    render(<EventForm mode="create" today={TODAY} />);
    fireEvent.click(allDayBox());
    expect(
      screen.queryByRole("button", { name: "Adicionar lembrete" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ajustes" })).toBeInTheDocument();
  });

  it("na edição, vem com os lembretes do evento e remove um", async () => {
    update.mockResolvedValue(success);
    render(
      <EventForm
        mode="edit"
        event={{ ...EVENT, reminders: [1440, 15] }}
        today={TODAY}
      />,
    );
    expect(screen.getByLabelText("Lembrete 1")).toHaveValue("1440");
    expect(screen.getByLabelText("Lembrete 2")).toHaveValue("15");

    click("Remover lembrete 1");
    click("Salvar");
    await waitFor(() =>
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({ id: "e1", reminders: [15] }),
      ),
    );
  });
});

// SPEC-49, CA7.
describe("EventForm com repetição", () => {
  beforeEach(() => {
    create.mockReset();
    update.mockReset();
  });

  function repeatSelect() {
    return screen.getByLabelText("Repetir");
  }

  it("mostra as cinco opções e o Até só com uma repetição escolhida", () => {
    render(<EventForm mode="create" today={TODAY} />);

    expect(
      Array.from(
        repeatSelect().querySelectorAll("option"),
        (option) => option.textContent,
      ),
    ).toEqual([
      "Não repete",
      "Todo dia",
      "Toda semana",
      "Todo mês",
      "Todo ano",
    ]);
    expect(repeatSelect()).toHaveValue("");
    expect(screen.queryByLabelText("Até")).not.toBeInTheDocument();

    type("Repetir", "weekly");
    expect(screen.getByLabelText("Até")).toBeInTheDocument();
  });

  it("envia a regra e limpa o Até ao voltar para Não repete", async () => {
    create.mockResolvedValue(success);
    render(<EventForm mode="create" today={TODAY} />);

    type("Título", "Feira");
    type("Repetir", "monthly");
    type("Até", "2026-12-31");
    type("Repetir", "");
    expect(screen.queryByLabelText("Até")).not.toBeInTheDocument();
    type("Repetir", "monthly");
    expect(screen.getByLabelText("Até")).toHaveValue("");
    type("Até", "2027-03-31");
    click("Adicionar");

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Feira",
          repeat: "monthly",
          repeatUntil: "2027-03-31",
        }),
      ),
    );
  });

  it("na edição, vem com a regra salva e mostra o erro do Até", async () => {
    update.mockResolvedValue({
      ok: false,
      errors: { repeatUntil: ["A repetição termina antes do início."] },
    });
    render(
      <EventForm
        mode="edit"
        today={TODAY}
        event={{ ...EVENT, repeat: "yearly", repeatUntil: "2030-11-13" }}
      />,
    );

    expect(repeatSelect()).toHaveValue("yearly");
    expect(screen.getByLabelText("Até")).toHaveValue("2030-11-13");

    click("Salvar");
    expect(
      await screen.findByText("A repetição termina antes do início."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Até")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });
});

// SPEC-50: o formulário de uma ocorrência da série.
describe("EventForm de uma ocorrência", () => {
  const daily: CalendarEvent = {
    ...EVENT,
    repeat: "daily",
    reminders: [15],
  };
  const occurrence = vi.mocked(updateEventOccurrence);

  beforeEach(() => {
    update.mockReset();
    occurrence.mockReset();
    occurrence.mockResolvedValue(success);
  });

  it("em só este, esconde Repetir, Até e Lembretes e aceita durar mais que o intervalo (CA9)", async () => {
    const onDone = vi.fn();
    render(
      <EventForm
        mode="edit"
        event={daily}
        today={TODAY}
        occurrence={{ date: "2026-11-13", scope: "this" }}
        onDone={onDone}
      />,
    );

    expect(screen.queryByLabelText("Repetir")).not.toBeInTheDocument();
    expect(screen.queryByText("Lembretes")).not.toBeInTheDocument();
    type("Data de fim", "2026-11-14");
    click("Salvar");

    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(occurrence).toHaveBeenCalledWith({
      id: "e1",
      occurrenceDate: "2026-11-13",
      scope: "this",
      title: "Dentista",
      allDay: false,
      startDate: "2026-11-13",
      startTime: "09:00",
      endDate: "2026-11-14",
      endTime: "10:00",
      location: "Rua A, 10",
      description: "Levar exames",
    });
    expect(update).not.toHaveBeenCalled();
  });

  it("em este e os próximos, manda a repetição e os lembretes", async () => {
    render(
      <EventForm
        mode="edit"
        event={daily}
        today={TODAY}
        occurrence={{ date: "2026-11-13", scope: "following" }}
      />,
    );

    expect(screen.getByLabelText("Repetir")).toHaveValue("daily");
    click("Salvar");

    await waitFor(() =>
      expect(occurrence).toHaveBeenCalledWith(
        expect.objectContaining({
          id: "e1",
          occurrenceDate: "2026-11-13",
          scope: "following",
          repeat: "daily",
          repeatUntil: null,
          reminders: [15],
        }),
      ),
    );
  });

  it("mostra Ocorrência não encontrada como alerta", async () => {
    occurrence.mockResolvedValue({
      ok: false,
      errors: { id: ["Ocorrência não encontrada."] },
    });
    render(
      <EventForm
        mode="edit"
        event={daily}
        today={TODAY}
        occurrence={{ date: "2026-11-13", scope: "this" }}
      />,
    );

    click("Salvar");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Ocorrência não encontrada.",
    );
  });
});
