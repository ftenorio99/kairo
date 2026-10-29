import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { authClient } from "@/lib/auth/client";

import {
  INVALID_CREDENTIALS,
  LoginForm,
  TOO_MANY_ATTEMPTS,
} from "./login-form";

const replace = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
vi.mock("@/lib/auth/client", () => ({
  authClient: { signIn: { email: vi.fn() } },
}));

const signInEmail = vi.mocked(authClient.signIn.email);

function failWith(status: number) {
  signInEmail.mockResolvedValue({
    data: null,
    error: { status, statusText: "" },
  } as unknown as Awaited<ReturnType<typeof signInEmail>>);
}

function submit() {
  fireEvent.change(screen.getByLabelText("E-mail"), {
    target: { value: "eu@exemplo.com" },
  });
  fireEvent.change(screen.getByLabelText("Senha"), {
    target: { value: "senha-qualquer" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
}

describe("LoginForm", () => {
  beforeEach(() => {
    signInEmail.mockReset();
    replace.mockReset();
  });

  it("mostra a mensagem genérica quando a credencial é inválida", async () => {
    failWith(401);
    render(<LoginForm />);

    submit();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      INVALID_CREDENTIALS,
    );
    expect(replace).not.toHaveBeenCalled();
  });

  it("avisa quando passa do limite de tentativas", async () => {
    failWith(429);
    render(<LoginForm />);

    submit();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      TOO_MANY_ATTEMPTS,
    );
  });

  it("vai para a página inicial depois de entrar", async () => {
    signInEmail.mockResolvedValue({
      data: {},
      error: null,
    } as unknown as Awaited<ReturnType<typeof signInEmail>>);
    render(<LoginForm />);

    submit();

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
    expect(signInEmail).toHaveBeenCalledWith({
      email: "eu@exemplo.com",
      password: "senha-qualquer",
    });
  });
});
