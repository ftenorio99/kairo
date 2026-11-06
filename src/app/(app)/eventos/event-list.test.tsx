import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { CalendarEvent } from "@/lib/events/types";

import { EventList } from "./event-list";

vi.mock("@/app/actions/events", () => ({
  createEvent: vi.fn(),
  updateEvent: vi.fn(),
  deleteEvent: vi.fn(),
}));

const TODAY = "2026-11-10";

function someEvent(id: string, title: string): CalendarEvent {
  return {
    id,
    title,
    description: null,
    location: null,
    allDay: true,
    startDate: "2026-11-13",
    startTime: null,
    endDate: "2026-11-13",
    endTime: null,
    repeat: null,
    repeatUntil: null,
    occurrenceDate: "2026-11-13",
    reminders: [],
    createdAt: new Date("2026-11-01T10:00:00Z"),
    updatedAt: new Date("2026-11-01T10:00:00Z"),
  };
}

describe("EventList", () => {
  it("mostra os próximos na ordem recebida, o formulário e o link dos passados", () => {
    render(
      <EventList
        events={[someEvent("b", "Segundo"), someEvent("a", "Primeiro")]}
        period="upcoming"
        today={TODAY}
      />,
    );

    expect(
      screen.getByRole("region", { name: "Novo evento" }),
    ).toBeInTheDocument();
    const items = within(
      screen.getByRole("region", { name: "Próximos eventos" }),
    ).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringContaining("Segundo"),
      expect.stringContaining("Primeiro"),
    ]);
    expect(
      screen.getByRole("link", { name: "Ver eventos passados" }),
    ).toHaveAttribute("href", "/eventos?periodo=passados");
  });

  it("mostra o estado vazio dos próximos", () => {
    render(<EventList events={[]} period="upcoming" today={TODAY} />);

    expect(screen.getByText("Nenhum evento próximo.")).toBeInTheDocument();
  });

  it("nos passados, não mostra o formulário e leva de volta aos próximos", () => {
    render(<EventList events={[]} period="past" today={TODAY} />);

    expect(
      screen.queryByRole("region", { name: "Novo evento" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Eventos passados" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Nenhum evento passado.")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Ver próximos eventos" }),
    ).toHaveAttribute("href", "/eventos");
  });
});
