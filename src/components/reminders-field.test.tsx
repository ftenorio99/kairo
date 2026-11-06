import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import type { ReminderValue } from "@/lib/reminders/types";

import {
  NO_ALL_DAY_TIME,
  NO_REMINDERS,
  RemindersField,
} from "./reminders-field";

// SPEC-26, CA12, e SPEC-27, CA4: a lista de lembretes por tipo de item.

function Harness({
  initial = [],
  timed = true,
  allDayTime = null,
  onChange,
}: {
  initial?: ReminderValue[];
  timed?: boolean;
  allDayTime?: string | null;
  onChange?: (value: ReminderValue[]) => void;
}) {
  const [value, setValue] = useState<ReminderValue[]>(initial);
  return (
    <RemindersField
      id="r"
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
      timed={timed}
      allDayTime={allDayTime}
    />
  );
}

function selects() {
  return screen.queryAllByRole("combobox");
}

function values() {
  return selects().map((select) => (select as HTMLSelectElement).value);
}

function add() {
  fireEvent.click(screen.getByRole("button", { name: "Adicionar lembrete" }));
}

describe("RemindersField", () => {
  it("começa sem lembretes e adiciona a primeira antecedência livre", () => {
    render(<Harness />);
    expect(screen.getByText(NO_REMINDERS)).toBeInTheDocument();

    add();
    expect(values()).toEqual(["0"]);
    add();
    // Em ordem de disparo: a maior antecedência primeiro.
    expect(values()).toEqual(["5", "0"]);
  });

  it("mostra as 9 antecedências e desabilita as já usadas nas outras linhas", () => {
    render(<Harness initial={[1440, 15]} />);

    const first = within(selects()[0]);
    expect(first.getAllByRole("option").map((o) => o.textContent)).toEqual([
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
    expect(
      first.getByRole("option", { name: "15 minutos antes" }),
    ).toBeDisabled();
    expect(first.getByRole("option", { name: "1 dia antes" })).toBeEnabled();
  });

  it("trocar uma antecedência reordena a lista", () => {
    const onChange = vi.fn();
    render(<Harness initial={[1440, 15]} onChange={onChange} />);

    fireEvent.change(screen.getByLabelText("Lembrete 2"), {
      target: { value: "10080" },
    });
    expect(onChange).toHaveBeenLastCalledWith([10080, 1440]);
    expect(values()).toEqual(["10080", "1440"]);
  });

  it("remove um lembrete sem mexer nos outros", () => {
    render(<Harness initial={[1440, 60, 15]} />);
    fireEvent.click(screen.getByRole("button", { name: "Remover lembrete 2" }));
    expect(values()).toEqual(["1440", "15"]);
  });

  it("esconde Adicionar lembrete com 5", () => {
    render(<Harness initial={[1440, 120, 60, 30]} />);
    add();
    expect(selects()).toHaveLength(5);
    expect(
      screen.queryByRole("button", { name: "Adicionar lembrete" }),
    ).not.toBeInTheDocument();
  });

  it("item sem hora: no máximo 1, o dia anterior no horário dos Ajustes", () => {
    render(<Harness timed={false} allDayTime="20:00" />);
    add();
    expect(values()).toEqual(["day-before"]);
    expect(
      within(selects()[0])
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["No dia anterior, às 20:00"]);
    expect(
      screen.queryByRole("button", { name: "Adicionar lembrete" }),
    ).not.toBeInTheDocument();
  });

  it("item sem hora sem horário nos Ajustes: aviso com o link, sem lista", () => {
    render(<Harness timed={false} />);
    expect(selects()).toHaveLength(0);
    expect(
      screen.queryByRole("button", { name: "Adicionar lembrete" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("group", { name: "Lembretes" }),
    ).toHaveAccessibleDescription(`${NO_ALL_DAY_TIME} Ajustes.`);
    expect(screen.getByRole("link", { name: "Ajustes" })).toHaveAttribute(
      "href",
      "/ajustes",
    );
  });

  it("mostra o erro ligado à lista", () => {
    render(
      <RemindersField
        id="r"
        value={[15]}
        onChange={() => {}}
        timed
        allDayTime={null}
        error="Lembrete inválido."
      />,
    );
    expect(
      screen.getByRole("group", { name: "Lembretes" }),
    ).toHaveAccessibleDescription("Lembrete inválido.");
    expect(screen.getByLabelText("Lembrete 1")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });
});
