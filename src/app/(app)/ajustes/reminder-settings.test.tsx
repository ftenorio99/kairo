import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { saveReminderSettings } from "@/app/actions/reminders";

import { ReminderSettings, SAVED } from "./reminder-settings";

vi.mock("@/app/actions/reminders", () => ({
  saveReminderSettings: vi.fn(),
}));

const save = vi.mocked(saveReminderSettings);
const LABEL =
  "Horário do aviso, no dia anterior, de eventos de dia inteiro e tarefas só com data";

// SPEC-26, CA12: a seção Lembretes salva e apaga o horário dos itens sem hora.
describe("ReminderSettings", () => {
  beforeEach(() => {
    save.mockReset();
  });

  it("começa vazio e salva o horário escolhido", async () => {
    save.mockResolvedValue({ ok: true, data: { allDayTime: "20:00" } });
    render(<ReminderSettings initialAllDayTime={null} />);

    expect(screen.getByLabelText(LABEL)).toHaveValue("");
    fireEvent.change(screen.getByLabelText(LABEL), {
      target: { value: "20:00" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(SAVED),
    );
    expect(save).toHaveBeenCalledWith({ allDayTime: "20:00" });
  });

  it("apagar o campo e salvar desliga o horário", async () => {
    save.mockResolvedValue({ ok: true, data: { allDayTime: null } });
    render(<ReminderSettings initialAllDayTime="20:00" />);

    expect(screen.getByLabelText(LABEL)).toHaveValue("20:00");
    fireEvent.change(screen.getByLabelText(LABEL), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(save).toHaveBeenCalledWith({ allDayTime: "" }));
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(SAVED),
    );
    expect(screen.getByLabelText(LABEL)).toHaveValue("");
  });

  it("mostra o erro do campo", async () => {
    save.mockResolvedValue({
      ok: false,
      errors: { allDayTime: ["Use uma hora válida no formato HH:MM."] },
    });
    render(<ReminderSettings initialAllDayTime={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));

    expect(
      await screen.findByText("Use uma hora válida no formato HH:MM."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("tira o erro ao alterar o horário", async () => {
    save.mockResolvedValue({
      ok: false,
      errors: { allDayTime: ["Use uma hora válida no formato HH:MM."] },
    });
    render(<ReminderSettings initialAllDayTime={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await screen.findByText("Use uma hora válida no formato HH:MM.");

    const field = screen.getByLabelText(LABEL);
    fireEvent.change(field, { target: { value: "20:00" } });
    expect(field).not.toHaveAttribute("aria-invalid");
    expect(
      screen.queryByText("Use uma hora válida no formato HH:MM."),
    ).not.toBeInTheDocument();
  });

  // SPEC-95, CA7: o horário é um dado, em mono.
  it("mostra o horário em font-mono", () => {
    render(<ReminderSettings initialAllDayTime="20:00" />);

    expect(screen.getByLabelText(LABEL)).toHaveClass("font-mono");
  });
});
