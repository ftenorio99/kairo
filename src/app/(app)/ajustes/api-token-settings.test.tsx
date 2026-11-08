import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createApiToken, revokeApiToken } from "@/app/actions/api-tokens";
import type { ApiToken } from "@/lib/api-tokens/types";

import {
  ApiTokenSettings,
  ONE_TIME_WARNING,
  formatDateTime,
} from "./api-token-settings";

vi.mock("@/app/actions/api-tokens", () => ({
  createApiToken: vi.fn(),
  revokeApiToken: vi.fn(),
}));

const routerRefresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: routerRefresh }),
}));

const create = vi.mocked(createApiToken);
const revoke = vi.mocked(revokeApiToken);

const TOKEN = `kairo_AbCdE${"x".repeat(38)}`;

const appToken: ApiToken = {
  id: "t1",
  name: "App de leitura",
  prefix: "kairo_AbCdE",
  // 14:05 em São Paulo (UTC-3).
  createdAt: new Date("2026-11-07T17:05:00Z"),
  lastUsedAt: null,
};

function tokenRow(name: string) {
  const row = screen
    .getByRole("list", { name: "Tokens ativos" })
    .querySelectorAll("li");
  const found = [...row].find((item) => item.textContent?.includes(name));
  if (!found) throw new Error(`linha ${name} não encontrada`);
  return within(found);
}

describe("ApiTokenSettings", () => {
  beforeEach(() => {
    create.mockReset();
    revoke.mockReset();
    routerRefresh.mockReset();
  });

  it("sem tokens mostra Nenhum token ativo. e o formulário", () => {
    render(<ApiTokenSettings initialTokens={[]} />);

    expect(screen.getByText("Nenhum token ativo.")).toBeInTheDocument();
    expect(screen.getByLabelText("Nome do token")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Gerar token" }),
    ).toBeInTheDocument();
  });

  // CA1 e CA5: o token inteiro aparece uma vez, com Copiar e o aviso, e some ao fechar.
  it("mostra o token gerado com o aviso e o botão Copiar, e o descarta ao fechar", async () => {
    create.mockResolvedValue({
      ok: true,
      data: { token: TOKEN, apiToken: appToken },
    });
    render(<ApiTokenSettings initialTokens={[]} />);

    fireEvent.change(screen.getByLabelText("Nome do token"), {
      target: { value: "App de leitura" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Gerar token" }));

    const box = await screen.findByRole("region", { name: "Token gerado" });
    expect(create).toHaveBeenCalledWith({ name: "App de leitura" });
    expect(within(box).getByText(TOKEN)).toBeInTheDocument();
    expect(within(box).getByText(ONE_TIME_WARNING)).toBeInTheDocument();
    expect(screen.getByLabelText("Nome do token")).toHaveValue("");

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    fireEvent.click(within(box).getByRole("button", { name: "Copiar" }));
    await waitFor(() =>
      expect(
        within(box).getByRole("button", { name: "Copiado" }),
      ).toBeInTheDocument(),
    );
    expect(writeText).toHaveBeenCalledWith(TOKEN);

    fireEvent.click(within(box).getByRole("button", { name: "Fechar" }));
    expect(screen.queryByText(TOKEN)).not.toBeInTheDocument();
  });

  // CA3: o erro do nome aparece no campo.
  it("mostra o erro do nome e não abre o quadro", async () => {
    create.mockResolvedValue({
      ok: false,
      errors: { name: ["Informe um nome"] },
    });
    render(<ApiTokenSettings initialTokens={[]} />);

    fireEvent.click(screen.getByRole("button", { name: "Gerar token" }));

    expect(await screen.findByText("Informe um nome")).toBeInTheDocument();
    expect(screen.getByLabelText("Nome do token")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(
      screen.queryByRole("region", { name: "Token gerado" }),
    ).not.toBeInTheDocument();
  });

  // CA4: nome, prefixo, criação e último uso.
  it("lista nome, prefixo, data de criação e último uso", () => {
    const used: ApiToken = {
      ...appToken,
      id: "t2",
      name: "Outro app",
      lastUsedAt: new Date("2026-11-08T01:30:00Z"),
    };
    render(<ApiTokenSettings initialTokens={[appToken, used]} />);

    const app = tokenRow("App de leitura");
    expect(app.getByText("kairo_AbCdE…")).toBeInTheDocument();
    expect(
      app.getByText("Criado em 07/11/2026 14:05 · Último uso: nunca"),
    ).toBeInTheDocument();
    expect(
      tokenRow("Outro app").getByText(/Último uso: 07\/11\/2026 22:30/),
    ).toBeInTheDocument();
  });

  // CA6: confirmação na própria linha.
  it("revoga só depois de confirmar, e cancelar mantém o token", async () => {
    revoke.mockResolvedValue({ ok: true, data: { id: "t1" } });
    render(<ApiTokenSettings initialTokens={[appToken]} />);

    fireEvent.click(
      tokenRow("App de leitura").getByRole("button", { name: "Revogar" }),
    );
    expect(
      screen.getByText(
        'Revogar o token "App de leitura"? O outro app perde o acesso.',
      ),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(revoke).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("button", { name: "Confirmar revogação" }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Revogar" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Confirmar revogação" }),
    );
    await waitFor(() => expect(revoke).toHaveBeenCalledWith("t1"));
  });

  // CA7: token que já não existe.
  it("mostra Token não encontrado. e recarrega a lista", async () => {
    revoke.mockResolvedValue({
      ok: false,
      errors: { id: ["Token não encontrado."] },
    });
    render(<ApiTokenSettings initialTokens={[appToken]} />);

    fireEvent.click(screen.getByRole("button", { name: "Revogar" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Confirmar revogação" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Token não encontrado.",
    );
    expect(routerRefresh).toHaveBeenCalledOnce();
  });

  it("formata datas como dd/mm/aaaa HH:mm em São Paulo", () => {
    expect(formatDateTime(new Date("2026-01-02T03:04:00Z"))).toBe(
      "02/01/2026 00:04",
    );
  });
});
