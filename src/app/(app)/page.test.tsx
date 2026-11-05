import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { getDayAgenda } from "@/app/actions/agenda";
import Home from "@/app/(app)/page";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("@/app/actions/tasks", () => ({
  completeTask: vi.fn(),
  reopenTask: vi.fn(),
}));
vi.mock("@/app/actions/agenda", () => ({ getDayAgenda: vi.fn() }));

const TODAY = "2026-11-10";

function renderHome(dia?: string) {
  vi.mocked(getDayAgenda).mockResolvedValue({
    ok: true,
    data: {
      today: TODAY,
      day: { date: TODAY, items: [], progress: { completed: 0, total: 0 } },
      overdue: [],
    },
  });
  return render(<Home searchParams={Promise.resolve(dia ? { dia } : {})} />);
}

// O conteúdo do dia vem de um Server Component assíncrono dentro do Suspense, que o jsdom
// não renderiza: ele é testado pelo DayView (agenda/day-view.test.tsx) e pelo e2e.
describe("página inicial", () => {
  it("mostra o nome kairo como título principal", () => {
    renderHome();

    expect(
      screen.getByRole("heading", { level: 1, name: "kairo" }),
    ).toBeInTheDocument();
  });

  it("tem links para as tarefas e os eventos", () => {
    renderHome();

    expect(screen.getByRole("link", { name: "Tarefas" })).toHaveAttribute(
      "href",
      "/tarefas",
    );
    expect(screen.getByRole("link", { name: "Eventos" })).toHaveAttribute(
      "href",
      "/eventos",
    );
  });
});
