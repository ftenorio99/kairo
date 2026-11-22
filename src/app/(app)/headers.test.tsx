import { render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";

import EventsPage from "@/app/(app)/eventos/page";
import MonthPage from "@/app/(app)/mes/page";
import Home from "@/app/(app)/page";
import WeekPage from "@/app/(app)/semana/page";
import TasksPage from "@/app/(app)/tarefas/page";

// As leituras ficam dentro do Suspense, que o jsdom não renderiza: aqui só o cabeçalho.
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("@/app/actions/agenda", () => ({
  getDayAgenda: vi.fn(),
  getWeekAgenda: vi.fn(),
  getMonthAgenda: vi.fn(),
}));
vi.mock("@/app/actions/tasks", () => ({ listTasks: vi.fn() }));
vi.mock("@/app/actions/lists", () => ({ listLists: vi.fn() }));
vi.mock("@/app/actions/events", () => ({ listEvents: vi.fn() }));

const searchParams = Promise.resolve({});

const pages: Array<[string, string | null, ReactElement]> = [
  // SPEC-112: nas visões da agenda, o h1 (data/semana/mês) fica dentro do Suspense.
  ["visão do dia", null, <Home key="home" searchParams={searchParams} />],
  [
    "visão da semana",
    null,
    <WeekPage key="week" searchParams={searchParams} />,
  ],
  ["visão do mês", null, <MonthPage key="month" searchParams={searchParams} />],
  ["tarefas", "Tarefas", <TasksPage key="tasks" searchParams={searchParams} />],
  [
    "eventos",
    "Eventos",
    <EventsPage key="events" searchParams={searchParams} />,
  ],
];

// SPEC-24, CA2 + SPEC-112: os atalhos e o "Sair" saem dos cabeçalhos; nas telas de agenda o
// h1 "kairo" saiu do shell estático para o título da visão assumir o h1.
describe.each(pages)("cabeçalho da tela %s", (_name, title, page) => {
  it(
    title ? `mantém o h1 "${title}"` : 'não renderiza o h1 "kairo" no shell',
    () => {
      render(page);

      if (title) {
        expect(
          screen.getByRole("heading", { level: 1, name: title }),
        ).toBeInTheDocument();
      } else {
        expect(
          screen.queryByRole("heading", { level: 1, name: "kairo" }),
        ).not.toBeInTheDocument();
      }
    },
  );

  it("não tem mais os links soltos nem o botão Sair", () => {
    render(page);

    for (const name of ["Tarefas", "Eventos", "Início"]) {
      expect(screen.queryByRole("link", { name })).not.toBeInTheDocument();
    }
    expect(
      screen.queryByRole("button", { name: "Sair" }),
    ).not.toBeInTheDocument();
  });
});
