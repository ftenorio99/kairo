import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { createEvent } from "@/app/actions/events";
import type { CalendarEvent } from "@/lib/events/types";

import { NewEvent } from "./new-event";

vi.mock("@/app/actions/events", () => ({
  createEvent: vi.fn(),
  updateEvent: vi.fn(),
}));

const TODAY = "2026-11-10";

const CREATED = { id: "e9", title: "Congresso" } as CalendarEvent;

// SPEC-93, CA10.
describe("NewEvent", () => {
  it('"Mais detalhes" abre o painel "Novo evento" com o que já foi preenchido', async () => {
    const create = vi.mocked(createEvent);
    create.mockResolvedValue({ ok: true, data: CREATED });
    render(<NewEvent today={TODAY} allDayTime={null} />);

    const row = screen.getByRole("region", { name: "Novo evento" });
    fireEvent.change(within(row).getByLabelText("Título"), {
      target: { value: "Congresso" },
    });
    fireEvent.change(within(row).getByLabelText("Data de início"), {
      target: { value: "2099-03-10" },
    });
    fireEvent.change(within(row).getByLabelText("Hora de início"), {
      target: { value: "09:00" },
    });
    fireEvent.click(within(row).getByRole("button", { name: "Mais detalhes" }));

    const dialog = await screen.findByRole("dialog", { name: "Novo evento" });
    expect(within(dialog).getByLabelText("Título")).toHaveValue("Congresso");
    expect(within(dialog).getByLabelText("Data de início")).toHaveValue(
      "2099-03-10",
    );
    expect(within(dialog).getByLabelText("Hora de início")).toHaveValue(
      "09:00",
    );
    expect(within(dialog).getByLabelText("Hora de fim")).toHaveValue("10:00");
    expect(within(dialog).getByLabelText("Local")).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Adicionar" }));
    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Congresso",
          startDate: "2099-03-10",
          startTime: "09:00",
        }),
      ),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Novo evento" }),
      ).not.toBeInTheDocument(),
    );
    expect(
      within(
        screen.getByRole("region", { name: "Novo evento" }),
      ).getByLabelText("Título"),
    ).toHaveValue("");
  });

  it('"Adicionar" na linha cria sem abrir o painel', async () => {
    const create = vi.mocked(createEvent);
    create.mockResolvedValue({ ok: true, data: CREATED });
    render(<NewEvent today={TODAY} allDayTime={null} />);

    const row = screen.getByRole("region", { name: "Novo evento" });
    fireEvent.change(within(row).getByLabelText("Título"), {
      target: { value: "Congresso" },
    });
    fireEvent.click(within(row).getByRole("button", { name: "Adicionar" }));

    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
