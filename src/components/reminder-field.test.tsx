import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { NO_ALL_DAY_TIME, ReminderField } from "./reminder-field";

// SPEC-26, CA12: as opções do campo Lembrete por tipo de item.

function optionLabels() {
  return within(screen.getByLabelText("Lembrete"))
    .getAllByRole("option")
    .map((option) => option.textContent);
}

describe("ReminderField", () => {
  it("item com hora: Sem lembrete e as 9 antecedências", () => {
    render(
      <ReminderField
        id="r"
        timed
        allDayTime={null}
        value={null}
        onChange={() => {}}
      />,
    );
    expect(optionLabels()).toEqual([
      "Sem lembrete",
      "Na hora",
      "5 minutos antes",
      "15 minutos antes",
      "30 minutos antes",
      "1 hora antes",
      "2 horas antes",
      "1 dia antes",
      "2 dias antes",
      "1 semana antes",
    ]);
    expect(screen.getByLabelText("Lembrete")).toHaveValue("");
  });

  it("item sem hora com o horário dos Ajustes: só o dia anterior", () => {
    render(
      <ReminderField
        id="r"
        timed={false}
        allDayTime="20:00"
        value="day-before"
        onChange={() => {}}
      />,
    );
    expect(optionLabels()).toEqual([
      "Sem lembrete",
      "No dia anterior, às 20:00",
    ]);
    expect(screen.getByLabelText("Lembrete")).toHaveValue("day-before");
  });

  it("item sem hora sem horário nos Ajustes: desabilitado, com o link", () => {
    render(
      <ReminderField
        id="r"
        timed={false}
        allDayTime={null}
        value={null}
        onChange={() => {}}
      />,
    );
    const select = screen.getByLabelText("Lembrete");
    expect(select).toBeDisabled();
    expect(select).toHaveValue("");
    expect(select).toHaveAccessibleDescription(`${NO_ALL_DAY_TIME} Ajustes.`);
    expect(screen.getByRole("link", { name: "Ajustes" })).toHaveAttribute(
      "href",
      "/ajustes",
    );
  });

  it("devolve a antecedência como número e Sem lembrete como null", () => {
    const onChange = vi.fn();
    render(
      <ReminderField
        id="r"
        timed
        allDayTime={null}
        value={15}
        onChange={onChange}
      />,
    );
    const select = screen.getByLabelText("Lembrete");
    expect(select).toHaveValue("15");

    fireEvent.change(select, { target: { value: "1440" } });
    expect(onChange).toHaveBeenLastCalledWith(1440);
    fireEvent.change(select, { target: { value: "" } });
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it("mostra o erro ligado ao campo", () => {
    render(
      <ReminderField
        id="r"
        timed
        allDayTime={null}
        value={null}
        onChange={() => {}}
        error="Lembrete inválido."
      />,
    );
    expect(screen.getByLabelText("Lembrete")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByLabelText("Lembrete")).toHaveAccessibleDescription(
      "Lembrete inválido.",
    );
  });
});
