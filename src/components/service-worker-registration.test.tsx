import { render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ServiceWorkerRegistration } from "./service-worker-registration";

function mockServiceWorker(register: ReturnType<typeof vi.fn>) {
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { register },
  });
}

afterEach(() => {
  // O jsdom não tem navigator.serviceWorker: volta a não ter.
  Reflect.deleteProperty(navigator, "serviceWorker");
  vi.restoreAllMocks();
});

// SPEC-24, CA9.
describe("ServiceWorkerRegistration", () => {
  it("não faz nada num navegador sem service worker", () => {
    expect("serviceWorker" in navigator).toBe(false);

    const { container } = render(<ServiceWorkerRegistration />);

    expect(container).toBeEmptyDOMElement();
  });

  it("registra o /sw.js com escopo / e sem cache do script", () => {
    const register = vi.fn().mockResolvedValue({});
    mockServiceWorker(register);

    render(<ServiceWorkerRegistration />);

    expect(register).toHaveBeenCalledWith("/sw.js", {
      scope: "/",
      updateViaCache: "none",
    });
  });

  it("uma falha no registro não lança nem aparece na tela", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mockServiceWorker(vi.fn().mockRejectedValue(new Error("sem https")));

    const { container } = render(<ServiceWorkerRegistration />);

    await waitFor(() => expect(warn).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});
