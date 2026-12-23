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
  scope: "read",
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
    expect(create).toHaveBeenCalledWith({
      name: "App de leitura",
      scope: "read",
    });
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

  it("tira o erro do nome ao digitar de novo ou trocar o escopo", async () => {
    create.mockResolvedValue({
      ok: false,
      errors: { name: ["Informe um nome"] },
    });
    render(<ApiTokenSettings initialTokens={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Gerar token" }));
    expect(await screen.findByText("Informe um nome")).toBeInTheDocument();

    const name = screen.getByLabelText("Nome do token");
    fireEvent.change(name, { target: { value: "Outro app" } });
    expect(name).not.toHaveAttribute("aria-invalid");
    expect(screen.queryByText("Informe um nome")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Gerar token" }));
    await screen.findByText("Informe um nome");
    fireEvent.click(screen.getByLabelText("Leitura e conclusão"));
    expect(screen.queryByText("Informe um nome")).not.toBeInTheDocument();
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
    // As datas ficam num <time> (SPEC-95): o texto da linha é conferido pelo parágrafo.
    expect(app.getByText(/^Criado em/)).toHaveTextContent(
      "Criado em 07/11/2026 14:05 · Último uso: nunca · Escopo: leitura",
    );
    expect(tokenRow("Outro app").getByText(/^Criado em/)).toHaveTextContent(
      /Último uso: 07\/11\/2026 22:30/,
    );
  });

  // SPEC-121, CA3: grupo Escopo com Leitura marcado; o escolhido vai para a action e o
  // grupo volta para Leitura depois de gerar.
  it("envia o escopo escolhido e volta o grupo para Leitura", async () => {
    create.mockResolvedValue({
      ok: true,
      data: { token: TOKEN, apiToken: { ...appToken, scope: "read_complete" } },
    });
    render(<ApiTokenSettings initialTokens={[]} />);

    const group = screen.getByRole("group", { name: "Escopo" });
    const read = within(group).getByRole("radio", { name: "Leitura" });
    const complete = within(group).getByRole("radio", {
      name: "Leitura e conclusão",
    });
    expect(read).toBeChecked();
    expect(complete).not.toBeChecked();

    fireEvent.change(screen.getByLabelText("Nome do token"), {
      target: { value: "App de tarefas" },
    });
    fireEvent.click(complete);
    expect(complete).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Gerar token" }));

    await screen.findByRole("region", { name: "Token gerado" });
    expect(create).toHaveBeenCalledWith({
      name: "App de tarefas",
      scope: "read_complete",
    });
    expect(read).toBeChecked();
  });

  it("mostra o escopo leitura e conclusão na linha do token", () => {
    render(
      <ApiTokenSettings
        initialTokens={[{ ...appToken, scope: "read_complete" }]}
      />,
    );

    expect(
      tokenRow("App de leitura").getByText(/^Criado em/),
    ).toHaveTextContent(/· Escopo: leitura e conclusão$/);
  });

  // SPEC-95, CA8: datas em <time> com font-mono; "nunca" fica em texto comum.
  it("mostra as datas em <time> mono e o nunca sem <time>", () => {
    const used: ApiToken = {
      ...appToken,
      id: "t2",
      name: "Outro app",
      lastUsedAt: new Date("2026-11-08T01:30:00Z"),
    };
    const { container } = render(
      <ApiTokenSettings initialTokens={[appToken, used]} />,
    );

    const rows = container.querySelectorAll("li");
    const neverUsed = [...rows].find((row) =>
      row.textContent?.includes("App de leitura"),
    )!;
    const times = neverUsed.querySelectorAll("time");
    expect(times).toHaveLength(1);
    expect(times[0]).toHaveTextContent("07/11/2026 14:05");
    expect(times[0]).toHaveAttribute("dateTime", "2026-11-07T17:05:00.000Z");
    expect(times[0]).toHaveClass("font-mono");
    expect(neverUsed).toHaveTextContent("Último uso: nunca");

    const usedRow = [...rows].find((row) =>
      row.textContent?.includes("Outro app"),
    )!;
    const usedTimes = usedRow.querySelectorAll("time");
    expect(usedTimes).toHaveLength(2);
    expect(usedTimes[1]).toHaveTextContent("07/11/2026 22:30");
    expect(usedTimes[1]).toHaveClass("font-mono");
  });

  // SPEC-95, CA9: o quadro do token gerado tem o fio em --rule e o token em mono.
  it("o quadro do token gerado usa o fio em --rule e o token em mono", async () => {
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
    expect(box).toHaveClass("border", "border-rule");
    expect(box).not.toHaveClass("border-primary");
    expect(within(box).getByTestId("created-token")).toHaveClass("font-mono");
    expect(within(box).getByRole("button", { name: "Copiar" })).toBeVisible();
    expect(within(box).getByRole("button", { name: "Fechar" })).toBeVisible();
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

  it("#221: revogar o token exibido fecha o quadro; revogar outro mantém", async () => {
    const other: ApiToken = { ...appToken, id: "t2", name: "Outro app" };
    create.mockResolvedValue({
      ok: true,
      data: { token: TOKEN, apiToken: appToken },
    });
    revoke.mockResolvedValue({ ok: true, data: { id: "t2" } });
    render(<ApiTokenSettings initialTokens={[appToken, other]} />);

    fireEvent.change(screen.getByLabelText("Nome do token"), {
      target: { value: "App de leitura" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Gerar token" }));
    expect(
      await screen.findByRole("region", { name: "Token gerado" }),
    ).toBeInTheDocument();

    fireEvent.click(
      tokenRow("Outro app").getByRole("button", { name: "Revogar" }),
    );
    fireEvent.click(
      tokenRow("Outro app").getByRole("button", {
        name: "Confirmar revogação",
      }),
    );
    await waitFor(() => expect(revoke).toHaveBeenCalledWith("t2"));
    expect(
      screen.getByRole("region", { name: "Token gerado" }),
    ).toBeInTheDocument();

    fireEvent.click(
      tokenRow("App de leitura").getByRole("button", { name: "Revogar" }),
    );
    fireEvent.click(
      tokenRow("App de leitura").getByRole("button", {
        name: "Confirmar revogação",
      }),
    );
    await waitFor(() => expect(revoke).toHaveBeenCalledWith("t1"));
    await waitFor(() =>
      expect(
        screen.queryByRole("region", { name: "Token gerado" }),
      ).not.toBeInTheDocument(),
    );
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
