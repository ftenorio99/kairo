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

  // SPEC-95, CA2: os campos são o Input base, com os atributos de antes.
  it("usa o Input base nos campos, com os mesmos atributos", () => {
    render(<LoginForm />);

    const email = screen.getByLabelText("E-mail");
    expect(email).toHaveAttribute("data-slot", "input");
    expect(email).toHaveAttribute("id", "email");
    expect(email).toHaveAttribute("name", "email");
    expect(email).toHaveAttribute("type", "email");
    expect(email).toHaveAttribute("autocomplete", "email");
    expect(email).toBeRequired();
    expect(email).toHaveClass("h-10", "md:text-base");
    expect(email).not.toHaveClass("md:text-sm");

    const password = screen.getByLabelText("Senha");
    expect(password).toHaveAttribute("data-slot", "input");
    expect(password).toHaveAttribute("id", "password");
    expect(password).toHaveAttribute("name", "password");
    expect(password).toHaveAttribute("type", "password");
    expect(password).toHaveAttribute("autocomplete", "current-password");
    expect(password).toBeRequired();
    expect(password).toHaveClass("h-10", "md:text-base");
  });

  // SPEC-95, CA3: com erro, os dois campos ficam marcados e ligados à mensagem.
  it.each([401, 400, 429])(
    "com a resposta %i, marca os dois campos e liga a mensagem",
    async (status) => {
      failWith(status);
      render(<LoginForm />);

      submit();

      const alert = await screen.findByRole("alert");
      for (const label of ["E-mail", "Senha"]) {
        const field = screen.getByLabelText(label);
        expect(field).toHaveAttribute("aria-invalid", "true");
        expect(field).toHaveAttribute("aria-describedby", alert.id);
      }
    },
  );

  it("ao enviar de novo, tira a marcação enquanto espera a resposta", async () => {
    failWith(401);
    render(<LoginForm />);
    submit();
    await screen.findByRole("alert");

    signInEmail.mockReturnValue(new Promise(() => {}) as never);
    submit();

    await waitFor(() =>
      expect(screen.getByLabelText("E-mail")).not.toHaveAttribute(
        "aria-invalid",
      ),
    );
    expect(screen.getByLabelText("Senha")).not.toHaveAttribute("aria-invalid");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
