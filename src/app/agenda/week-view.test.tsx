import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { buildDays } from "@/lib/agenda/build";
import type { WeekAgenda } from "@/lib/agenda/types";

import { someEvent } from "./fixtures";
import { WeekView } from "./week-view";

vi.mock("@/app/actions/tasks", () => ({
  completeTask: vi.fn(),
  reopenTask: vi.fn(),
}));
vi.mock("@/app/actions/events", () => ({}));

const TODAY = "2026-11-10";

function week(start: string, today = TODAY): WeekAgenda {
  const end = new Date(`${start}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 6);
  return {
    today,
    start,
    days: buildDays(
      start,
      end.toISOString().slice(0, 10),
      [
        someEvent({
          title: "Viagem",
          allDay: true,
          startDate: "2026-11-12",
          startTime: null,
          endDate: "2026-11-14",
          endTime: null,
        }),
      ],
      [],
    ),
  };
}

function link(name: string) {
  return screen.getByRole("link", { name });
}

describe("WeekView", () => {
  it("mostra os 7 dias de segunda a domingo, com os cabeçalhos levando ao dia", () => {
    render(<WeekView agenda={week("2026-11-09")} />);

    const heading = screen.getByRole("heading", {
      level: 1,
      name: "9 a 15 de nov.",
    });
    expect(heading).toHaveClass(
      "text-3xl",
      "font-extrabold",
      "tracking-[-0.025em]",
    );
    const headings = screen.getAllByRole("heading", { level: 3 });
    expect(headings).toHaveLength(7);
    expect(headings[0]).toHaveTextContent("seg., 9 de nov.");
    expect(headings[6]).toHaveTextContent("dom., 15 de nov.");
    expect(link("seg., 9 de nov.")).toHaveAttribute("href", "/?dia=2026-11-09");
  });

  it("marca hoje e põe o evento de 3 dias em cada dia", () => {
    render(<WeekView agenda={week("2026-11-09")} />);

    const tuesday = screen.getByRole("region", { name: "ter., 10 de nov." });
    expect(within(tuesday).getByText("Hoje")).toBeInTheDocument();
    expect(within(tuesday).getByText("Nada.")).toHaveClass(
      "text-xs",
      "text-muted-foreground",
    );
    expect(screen.getAllByText("Viagem")).toHaveLength(3);
  });

  it("navega entre semanas e troca de visão preservando hoje", () => {
    render(<WeekView agenda={week("2026-11-09")} />);

    expect(link("Semana anterior")).toHaveAttribute(
      "href",
      "/semana?dia=2026-11-02",
    );
    expect(link("Esta semana")).toHaveAttribute("href", "/semana");
    expect(link("Próxima semana")).toHaveAttribute(
      "href",
      "/semana?dia=2026-11-16",
    );
    const switcher = screen.getByRole("navigation", {
      name: "Visão da agenda",
    });
    expect(
      within(switcher).getByRole("link", { name: "Semana" }),
    ).toHaveAttribute("aria-current", "page");
    expect(within(switcher).getByRole("link", { name: "Dia" })).toHaveAttribute(
      "href",
      "/?dia=2026-11-10",
    );
    // SPEC-52, CA6: o mês do dia em foco.
    expect(within(switcher).getByRole("link", { name: "Mês" })).toHaveAttribute(
      "href",
      "/mes?dia=2026-11-10",
    );
  });

  it("numa semana sem hoje, 'Dia' e 'Mês' levam à segunda e nenhum dia é marcado", () => {
    render(<WeekView agenda={week("2026-11-16")} />);

    const switcher = screen.getByRole("navigation", {
      name: "Visão da agenda",
    });
    expect(within(switcher).getByRole("link", { name: "Dia" })).toHaveAttribute(
      "href",
      "/?dia=2026-11-16",
    );
    expect(within(switcher).getByRole("link", { name: "Mês" })).toHaveAttribute(
      "href",
      "/mes?dia=2026-11-16",
    );
    expect(screen.queryByText("Hoje")).not.toBeInTheDocument();
  });
});

// SPEC-50, CA10: os itens da semana continuam sem Editar e Excluir.
describe("WeekView sem edição", () => {
  it("não mostra botões nos eventos", () => {
    render(<WeekView agenda={week("2026-11-09")} />);

    expect(screen.getAllByText("Viagem").length).toBeGreaterThan(0);
    expect(
      screen.queryByRole("button", { name: "Editar" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Excluir" }),
    ).not.toBeInTheDocument();
  });

  // SPEC-93, CA4: a seção de hoje tem o texto "Hoje" e o fio em --rule; as outras, não.
  it("marca o dia de hoje com o fio em --rule", () => {
    render(<WeekView agenda={week("2026-11-09")} />);

    const today = screen.getByRole("region", { name: "ter., 10 de nov." });
    expect(within(today).getByText("Hoje")).toBeInTheDocument();
    expect(today).toHaveClass("border-l", "border-l-rule");
    const other = screen.getByRole("region", { name: "qua., 11 de nov." });
    expect(other).not.toHaveClass("border-l-rule");
  });
});
