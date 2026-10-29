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
});
