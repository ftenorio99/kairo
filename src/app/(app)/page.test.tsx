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
      nowTime: "12:00",
      day: { date: TODAY, items: [], progress: { completed: 0, total: 0 } },
      overdue: [],
      completedToday: 0,
      completedThisWeek: 0,
    },
  });
  return render(<Home searchParams={Promise.resolve(dia ? { dia } : {})} />);
}

// O conteúdo do dia (incluindo o h1 da data, SPEC-112) vem de um Server Component assíncrono
// dentro do Suspense, que o jsdom não renderiza: ele é testado pelo DayView e pelo e2e.
describe("página inicial", () => {
  it("renderiza o shell da visão do dia sem h1 kairo duplicado", () => {
    renderHome();

    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(screen.getByText("Carregando o dia…")).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { level: 1, name: "kairo" }),
    ).not.toBeInTheDocument();
  });
});
