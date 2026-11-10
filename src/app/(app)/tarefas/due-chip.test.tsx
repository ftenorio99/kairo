import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { DueChip } from "./due-chip";

const TODAY = "2026-10-30";

function chip() {
  return document.querySelector<HTMLElement>('[data-slot="due-chip"]');
}

// SPEC-92, CA7 a CA10.
describe("DueChip", () => {
  it("CA7: marca a atrasada em âmbar, com o texto e a data", () => {
    render(
      <DueChip
        dueDate="2026-10-28"
        dueTime={null}
        today={TODAY}
        completed={false}
      />,
    );

    expect(chip()).toHaveTextContent("Atrasada");
    expect(chip()).toHaveTextContent("qua., 28 de out.");
    expect(chip()).toHaveClass("text-warning", "border-warning");
  });

  it("CA8: marca a de hoje em âmbar, com a hora, mesmo já passada", () => {
    render(
      <DueChip
        dueDate={TODAY}
        dueTime="07:00"
        today={TODAY}
        completed={false}
      />,
    );

    expect(chip()).toHaveTextContent("Hoje");
    expect(chip()).toHaveTextContent("07:00");
    expect(chip()).not.toHaveTextContent("Atrasada");
    expect(chip()).toHaveClass("text-warning", "border-warning");
  });

  it("CA9: deixa neutra a data futura", () => {
    render(
      <DueChip
        dueDate="2026-11-13"
        dueTime="09:30"
        today={TODAY}
        completed={false}
      />,
    );

    expect(chip()).toHaveTextContent("sex., 13 de nov., 09:30");
    expect(chip()).not.toHaveClass("text-warning");
    expect(chip()).toHaveClass("bg-muted");
  });

  it("CA9: deixa neutra a concluída, mesmo com a data já passada", () => {
    render(
      <DueChip dueDate="2026-10-01" dueTime={null} today={TODAY} completed />,
    );

    expect(chip()).not.toHaveTextContent("Atrasada");
    expect(chip()).not.toHaveClass("text-warning");
  });

  it("CA9: não mostra chip sem data", () => {
    render(
      <DueChip dueDate={null} dueTime={null} today={TODAY} completed={false} />,
    );
    expect(chip()).toBeNull();
  });

  it("CA10: a data e a hora ficam em mono", () => {
    render(
      <DueChip
        dueDate="2026-11-13"
        dueTime="09:30"
        today={TODAY}
        completed={false}
      />,
    );

    const time = screen.getByText("sex., 13 de nov., 09:30");
    expect(time.tagName).toBe("TIME");
    expect(time).toHaveClass("font-mono", "tabular-nums");
    expect(time).toHaveAttribute("dateTime", "2026-11-13T09:30");
  });
});
