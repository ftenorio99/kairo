import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import Home from "@/app/page";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));

describe("página inicial", () => {
  it("mostra o nome kairo como título principal", () => {
    render(<Home />);

    expect(
      screen.getByRole("heading", { level: 1, name: "kairo" }),
    ).toBeInTheDocument();
  });

  it("tem um link para a lista de tarefas", () => {
    render(<Home />);

    expect(screen.getByRole("link", { name: "Tarefas" })).toHaveAttribute(
      "href",
      "/tarefas",
    );
  });

  it("tem um link para os eventos", () => {
    render(<Home />);

    expect(screen.getByRole("link", { name: "Eventos" })).toHaveAttribute(
      "href",
      "/eventos",
    );
  });
});
