import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { OFFLINE_MESSAGE, OfflineNotice } from "./offline-notice";

function setOnline(online: boolean) {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(online);
}

afterEach(() => vi.restoreAllMocks());

// SPEC-24, CA10.
describe("OfflineNotice", () => {
  it("não mostra o aviso enquanto há conexão", () => {
    setOnline(true);
    render(<OfflineNotice />);

    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("mostra o aviso no evento offline e o tira no evento online", () => {
    setOnline(true);
    render(<OfflineNotice />);

    act(() => {
      setOnline(false);
      window.dispatchEvent(new Event("offline"));
    });
    expect(screen.getByRole("status")).toHaveTextContent(OFFLINE_MESSAGE);

    act(() => {
      setOnline(true);
      window.dispatchEvent(new Event("online"));
    });
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("mostra o aviso quando a página já abre sem conexão", () => {
    setOnline(false);
    render(<OfflineNotice />);

    expect(screen.getByRole("status")).toHaveTextContent(
      "Sem conexão com a internet. As mudanças não serão salvas até ela voltar.",
    );
  });
});
