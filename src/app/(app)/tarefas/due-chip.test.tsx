import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { DueChip } from "./due-chip";

const TODAY = "2026-10-30";
const NOW_TIME = "12:00";

function chip() {
  return document.querySelector<HTMLElement>('[data-slot="due-chip"]');
}

// SPEC-92, CA7 a CA10, e #150.
describe("DueChip", () => {
  it("CA7: marca a atrasada em âmbar, com o texto e a data", () => {
    render(
      <DueChip
        dueDate="2026-10-28"
        dueTime={null}
        today={TODAY}
        nowTime={NOW_TIME}
        completed={false}
      />,
    );

    expect(chip()).toHaveTextContent("Atrasada");
    expect(chip()).toHaveTextContent("qua., 28 de out.");
    expect(chip()).toHaveClass("text-warning", "border-warning");
  });

  // #150, CA2 e CA6: substitui o CA8 da SPEC-92 (a de hoje com a hora passada vence).
  it("#150 CA6: marca a de hoje com a hora já passada como atrasada, com a data e a hora", () => {
    render(
      <DueChip
        dueDate={TODAY}
        dueTime="07:00"
        today={TODAY}
        nowTime={NOW_TIME}
        completed={false}
      />,
    );

    expect(chip()).toHaveAttribute("data-status", "overdue");
    expect(chip()).toHaveTextContent("Atrasada");
    expect(chip()).toHaveTextContent("sex., 30 de out., 07:00");
    expect(chip()).not.toHaveTextContent("Hoje");
    expect(chip()).toHaveClass("text-warning", "border-warning");
  });

  it("#150 CA6: a de hoje com a hora ainda por vir continua com Hoje e a hora", () => {
    render(
      <DueChip
        dueDate={TODAY}
        dueTime="12:00"
        today={TODAY}
        nowTime={NOW_TIME}
        completed={false}
      />,
    );

    expect(chip()).toHaveAttribute("data-status", "today");
    expect(chip()).toHaveTextContent("Hoje");
    expect(chip()).toHaveTextContent("12:00");
    expect(chip()).not.toHaveTextContent("Atrasada");
    expect(chip()).toHaveClass("text-warning", "border-warning");
  });

  it("#150 CA3: a de hoje sem hora continua com Hoje", () => {
    render(
      <DueChip
        dueDate={TODAY}
        dueTime={null}
        today={TODAY}
        nowTime="23:59"
        completed={false}
      />,
    );

    expect(chip()).toHaveAttribute("data-status", "today");
    expect(chip()).toHaveTextContent("Hoje");
  });

  it("#150 CA4: a concluída de hoje com a hora passada não é atrasada", () => {
    render(
      <DueChip
        dueDate={TODAY}
        dueTime="07:00"
        today={TODAY}
        nowTime={NOW_TIME}
        completed
      />,
    );

    expect(chip()).not.toHaveTextContent("Atrasada");
    expect(chip()).not.toHaveClass("text-warning");
  });

  it("CA9: deixa neutra a data futura", () => {
    render(
      <DueChip
        dueDate="2026-11-13"
        dueTime="09:30"
        today={TODAY}
        nowTime={NOW_TIME}
        completed={false}
      />,
    );

    expect(chip()).toHaveTextContent("sex., 13 de nov., 09:30");
    expect(chip()).not.toHaveClass("text-warning");
    expect(chip()).toHaveClass("bg-muted");
  });

  it("CA9: deixa neutra a concluída, mesmo com a data já passada", () => {
    render(
      <DueChip
        dueDate="2026-10-01"
        dueTime={null}
        today={TODAY}
        nowTime={NOW_TIME}
        completed
      />,
    );

    expect(chip()).not.toHaveTextContent("Atrasada");
    expect(chip()).not.toHaveClass("text-warning");
  });

  it("CA9: não mostra chip sem data", () => {
    render(
      <DueChip
        dueDate={null}
        dueTime={null}
        today={TODAY}
        nowTime={NOW_TIME}
        completed={false}
      />,
    );
    expect(chip()).toBeNull();
  });

  it("CA10: a data e a hora ficam em mono", () => {
    render(
      <DueChip
        dueDate="2026-11-13"
        dueTime="09:30"
        today={TODAY}
        nowTime={NOW_TIME}
        completed={false}
      />,
    );

    const time = screen.getByText("sex., 13 de nov., 09:30");
    expect(time.tagName).toBe("TIME");
    expect(time).toHaveClass("font-mono", "tabular-nums");
    expect(time).toHaveAttribute("dateTime", "2026-11-13T09:30");
  });
});
