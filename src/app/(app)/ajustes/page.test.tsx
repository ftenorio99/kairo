import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import SettingsPage from "./page";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
}));

vi.mock("@/app/actions/api-tokens", () => ({
  getApiTokens: vi.fn(() => new Promise(() => {})),
}));
vi.mock("@/app/actions/push", () => ({
  getPushStatus: vi.fn(() => new Promise(() => {})),
}));
vi.mock("@/app/actions/reminders", () => ({
  getReminderSettings: vi.fn(() => new Promise(() => {})),
}));

// SPEC-112, CA3: seção Conta em /ajustes com o botão Sair.
describe("SettingsPage", () => {
  it("mostra a seção Conta com o botão Sair", () => {
    render(<SettingsPage />);

    const account = screen.getByRole("region", { name: "Conta" });
    expect(
      within(account).getByRole("heading", { level: 2, name: "Conta" }),
    ).toHaveClass("font-bold");
    expect(
      within(account).getByRole("button", { name: "Sair" }),
    ).toBeInTheDocument();
  });
});
