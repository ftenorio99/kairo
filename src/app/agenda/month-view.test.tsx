import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { someEvent, someMonthAgenda, someTask } from "./fixtures";
import { MonthView } from "./month-view";

// SPEC-52, CA5: o componente com a agenda pronta. O jsdom não aplica media queries, então
// as duas formas da célula são conferidas pelo DOM (data-size e as classes).

const TODAY = "2026-11-10";

function link(name: string) {
  return screen.getByRole("link", { name });
}

function cell(name: string | RegExp) {
  return screen.getByRole("link", { name });
}

describe("MonthView", () => {
  it("mostra o título, as 7 colunas e as semanas completas do mês", () => {
    render(<MonthView agenda={someMonthAgenda("2026-11-17", TODAY)} />);

    const heading = screen.getByRole("heading", {
      level: 1,
      name: "novembro de 2026",
    });
    expect(heading).toHaveClass(
      "text-3xl",
      "font-extrabold",
      "tracking-[-0.025em]",
    );
    const weekdays = ["dom.", "seg.", "ter.", "qua.", "qui.", "sex.", "sáb."];
    const header = screen.getByText("dom.").parentElement!;
    expect(Array.from(header.children, (item) => item.textContent)).toEqual(
      weekdays,
    );

    // 01/11 a 05/12: 5 semanas, 35 dias.
    const days = within(
      screen.getByRole("list", { name: "Dias do mês" }),
    ).getAllByRole("link");
    expect(days).toHaveLength(35);
    expect(days[0]).toHaveAttribute("href", "/?dia=2026-11-01");
    expect(days[34]).toHaveAttribute("href", "/?dia=2026-12-05");
    // #231: cada data fica na coluna do seu dia da semana.
    days.forEach((day, index) =>
      expect(day.getAttribute("aria-label")).toContain(
        `${weekdays[index % 7]}, `,
      ),
    );
  });

  it("esmaece os dias dos meses vizinhos e destaca hoje", () => {
    render(<MonthView agenda={someMonthAgenda("2026-11-17", TODAY)} />);

    expect(cell("ter., 1 de dez.")).toHaveAttribute("data-outside", "true");
    expect(cell("ter., 1 de dez.")).toHaveClass("opacity-60");
    expect(cell("dom., 1 de nov.")).not.toHaveAttribute("data-outside");

    // SPEC-93, CA4: hoje com contorno em --rule e número em peso 700, sem fundo tingido.
    const today = cell("Hoje, ter., 10 de nov.");
    expect(today).toHaveAttribute("aria-current", "date");
    expect(today).toHaveClass("outline-rule", "-outline-offset-1");
    expect(today.className).not.toMatch(/bg-primary/);
    expect(within(today).getByTestId("day-number")).toHaveClass("font-bold");
    expect(cell("qua., 11 de nov.")).not.toHaveAttribute("aria-current");
    expect(cell("qua., 11 de nov.")).not.toHaveClass("outline-rule");
  });

  // SPEC-93, CA5: sem fio duplo, cada célula só tem fio à direita e embaixo.
  it("monta a grade com fios simples entre as células", () => {
    render(<MonthView agenda={someMonthAgenda("2026-11-17", TODAY)} />);

    expect(screen.getByRole("list", { name: "Dias do mês" })).toHaveClass(
      "border-t",
      "border-l",
    );
    const day = cell("qua., 11 de nov.");
    expect(day).toHaveClass("border-r", "border-b", "p-1.5", "md:min-h-28");
    expect(day.className).not.toMatch(/(^|\s)border(\s|$)/);
  });

  it("mostra até 3 itens e +N na tela larga, e a quantidade na estreita", () => {
    const tasks = Array.from({ length: 4 }, (_, index) =>
      someTask({
        id: `t${index}`,
        title: `Tarefa ${index}`,
        dueDate: "2026-11-13",
      }),
    );
    const events = [
      someEvent({
        title: "Dentista",
        startDate: "2026-11-13",
        endDate: "2026-11-13",
      }),
    ];
    render(
      <MonthView
        agenda={someMonthAgenda("2026-11-17", TODAY, events, tasks)}
      />,
    );

    const friday = cell("sex., 13 de nov., 5 itens");
    expect(friday).toHaveAttribute("href", "/?dia=2026-11-13");

    const wide = friday.querySelector('[data-size="wide"]')!;
    expect(wide).toHaveClass("hidden", "md:block");
    // Ordem da SPEC-17: as tarefas sem hora antes do evento das 09:00.
    expect(
      Array.from(wide.querySelectorAll("li"), (item) => item.textContent),
    ).toEqual(["Tarefa 0", "Tarefa 1", "Tarefa 2", "+2"]);

    const narrow = friday.querySelector('[data-size="narrow"]')!;
    expect(narrow).toHaveClass("md:hidden");
    expect(narrow).toHaveTextContent("5");
  });

  // SPEC-142, CA7: a visão do mês continua só com o horário, sem a duração.
  it("mostra o horário do evento sem a duração", () => {
    const events = [
      someEvent({
        title: "Dentista",
        startDate: "2026-11-13",
        startTime: "09:00",
        endDate: "2026-11-13",
        endTime: "10:00",
      }),
    ];
    render(<MonthView agenda={someMonthAgenda("2026-11-17", TODAY, events)} />);

    const friday = cell("sex., 13 de nov., 1 item");
    const [item] = friday.querySelectorAll('[data-size="wide"] li');
    expect(item).toHaveTextContent("09:00–10:00 Dentista");
    expect(friday).not.toHaveTextContent("1h");
    expect(friday.querySelector('[data-slot="duration"]')).toBeNull();
  });

  it("um dia com 1 item, com hora e concluído, e um dia vazio", () => {
    const done = someTask({
      title: "Pagar a luz",
      dueDate: "2026-11-20",
      dueTime: "09:00",
      completedAt: new Date("2026-11-20T12:00:00Z"),
    });
    render(
      <MonthView agenda={someMonthAgenda("2026-11-17", TODAY, [], [done])} />,
    );

    const day = cell("sex., 20 de nov., 1 item");
    const [item] = day.querySelectorAll('[data-size="wide"] li');
    expect(item).toHaveTextContent("09:00 Pagar a luz");
    expect(item).toHaveClass("line-through");

    const empty = cell("sáb., 21 de nov.");
    expect(empty.querySelector('[data-size="narrow"]')).toBeNull();
    expect(empty.querySelectorAll("li")).toHaveLength(0);
  });

  it("navega entre meses e troca de visão preservando a data em foco", () => {
    render(<MonthView agenda={someMonthAgenda("2026-11-17", TODAY)} />);

    expect(link("Mês anterior")).toHaveAttribute("href", "/mes?dia=2026-10-01");
    expect(link("Este mês")).toHaveAttribute("href", "/mes");
    expect(link("Próximo mês")).toHaveAttribute("href", "/mes?dia=2026-12-01");

    const switcher = screen.getByRole("navigation", {
      name: "Visão da agenda",
    });
    expect(within(switcher).getByRole("link", { name: "Mês" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(
      within(switcher).getByRole("link", { name: "Semana" }),
    ).toHaveAttribute("href", "/semana?dia=2026-11-17");
    expect(within(switcher).getByRole("link", { name: "Dia" })).toHaveAttribute(
      "href",
      "/?dia=2026-11-17",
    );
  });

  it("num mês sem hoje, 'Semana' e 'Dia' preservam a data em foco", () => {
    render(<MonthView agenda={someMonthAgenda("2027-02-10", TODAY)} />);

    expect(
      screen.getByRole("heading", { level: 1, name: "fevereiro de 2027" }),
    ).toBeInTheDocument();
    const switcher = screen.getByRole("navigation", {
      name: "Visão da agenda",
    });
    expect(
      within(switcher).getByRole("link", { name: "Semana" }),
    ).toHaveAttribute("href", "/semana?dia=2027-02-10");
    expect(within(switcher).getByRole("link", { name: "Dia" })).toHaveAttribute(
      "href",
      "/?dia=2027-02-10",
    );
    expect(
      screen.queryByRole("link", { current: "date" }),
    ).not.toBeInTheDocument();
  });
});
