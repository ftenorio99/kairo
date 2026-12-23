import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { buildDays } from "@/lib/agenda/build";
import type { WeekAgenda } from "@/lib/agenda/types";

import { someEvent, someTask } from "./fixtures";
import { WeekView } from "./week-view";

vi.mock("@/app/actions/tasks", () => ({
  completeTask: vi.fn(),
  reopenTask: vi.fn(),
}));
vi.mock("@/app/actions/events", () => ({}));

const TODAY = "2026-11-10";

function week(start: string, today = TODAY, focusDate?: string): WeekAgenda {
  const end = new Date(`${start}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 6);
  const endDate = end.toISOString().slice(0, 10);
  return {
    today,
    focusDate:
      focusDate ?? (today >= start && today <= endDate ? today : start),
    start,
    days: buildDays(
      start,
      endDate,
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

  it("navega entre semanas e troca de visão preservando a data em foco", () => {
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

  it("numa semana sem hoje, preserva a data em foco e não marca nenhum dia", () => {
    render(<WeekView agenda={week("2026-11-16", TODAY, "2026-11-18")} />);

    const switcher = screen.getByRole("navigation", {
      name: "Visão da agenda",
    });
    expect(within(switcher).getByRole("link", { name: "Dia" })).toHaveAttribute(
      "href",
      "/?dia=2026-11-18",
    );
    expect(within(switcher).getByRole("link", { name: "Mês" })).toHaveAttribute(
      "href",
      "/mes?dia=2026-11-18",
    );
    expect(screen.queryByText("Hoje")).not.toBeInTheDocument();
  });

  it("preserva no seletor uma data de foco diferente de hoje na semana", () => {
    render(<WeekView agenda={week("2026-11-09", TODAY, "2026-11-12")} />);

    const switcher = screen.getByRole("navigation", {
      name: "Visão da agenda",
    });
    expect(within(switcher).getByRole("link", { name: "Dia" })).toHaveAttribute(
      "href",
      "/?dia=2026-11-12",
    );
    expect(within(switcher).getByRole("link", { name: "Mês" })).toHaveAttribute(
      "href",
      "/mes?dia=2026-11-12",
    );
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

// SPEC-142, CA6: o cartão da semana mostra a duração do evento com hora, montada no servidor.
describe("WeekView com a duração", () => {
  it("mostra a duração total do evento com hora, e nada no de dia inteiro", () => {
    const start = "2026-11-09";
    render(
      <WeekView
        agenda={{
          today: TODAY,
          focusDate: TODAY,
          start,
          days: buildDays(
            start,
            "2026-11-15",
            [
              someEvent({
                id: "e2",
                title: "Plantão",
                startDate: "2026-11-10",
                startTime: "22:00",
                endDate: "2026-11-11",
                endTime: "02:00",
              }),
              someEvent({
                id: "e3",
                title: "Feriado",
                allDay: true,
                startDate: "2026-11-12",
                startTime: null,
                endDate: "2026-11-12",
                endTime: null,
              }),
            ],
            [],
          ),
        }}
      />,
    );

    const tuesday = screen.getByRole("region", { name: "ter., 10 de nov." });
    const wednesday = screen.getByRole("region", { name: "qua., 11 de nov." });
    const thursday = screen.getByRole("region", { name: "qui., 12 de nov." });
    expect(tuesday.querySelector('[data-slot="time-cell"]')).toHaveTextContent(
      "a partir das 22:00 · Duração: 4h",
    );
    expect(
      wednesday.querySelector('[data-slot="time-cell"]'),
    ).toHaveTextContent("até as 02:00 · Duração: 4h");
    expect(thursday.querySelector('[data-slot="duration"]')).toBeNull();
    expect(within(thursday).getByText("Dia inteiro")).toBeInTheDocument();
  });
});

// #158, CA9: o contador de concluídas hoje fica só na visão do dia.
describe("WeekView sem as concluídas hoje", () => {
  it("mostra o progresso do dia, mas não o contador de concluídas hoje", () => {
    const start = "2026-11-09";
    render(
      <WeekView
        agenda={{
          today: TODAY,
          focusDate: TODAY,
          start,
          days: buildDays(
            start,
            "2026-11-15",
            [],
            [
              someTask({
                id: "done",
                title: "Feita",
                completedAt: new Date("2026-11-10T15:00:00Z"),
              }),
              someTask({ id: "open", title: "Aberta" }),
            ],
          ),
        }}
      />,
    );

    const tuesday = screen.getByRole("region", { name: "ter., 10 de nov." });
    expect(
      within(tuesday).getByText("1 de 2 tarefas concluídas"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/concluídas? hoje/)).not.toBeInTheDocument();
  });
});
