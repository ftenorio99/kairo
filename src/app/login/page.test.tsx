import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import LoginPage from "./page";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("@/lib/auth/client", () => ({
  authClient: { signIn: { email: vi.fn() } },
}));

// SPEC-95, CA1: o nome no login segue a tipografia de título do docs/design.md.
describe("LoginPage", () => {
  it("mostra o kairo em peso 800, com tracking negativo", () => {
    render(<LoginPage />);

    const heading = screen.getByRole("heading", { level: 1, name: "kairo" });
    expect(heading).toHaveClass("font-extrabold", "tracking-[-0.025em]");
    expect(heading).not.toHaveClass("font-semibold");
  });
});
