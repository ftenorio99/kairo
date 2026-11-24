// @vitest-environment node
import { refresh } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as service from "@/lib/api-tokens/service";
import type { ApiToken } from "@/lib/api-tokens/types";
import { requireSession } from "@/lib/auth/session";

import { createApiToken, getApiTokens, revokeApiToken } from "./api-tokens";

vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireSession: vi.fn() }));
vi.mock("@/lib/api-tokens/service", () => ({
  createApiToken: vi.fn(),
  listApiTokens: vi.fn(),
  revokeApiToken: vi.fn(),
}));

const USER_ID = "u1";
const TOKEN = `kairo_${"a".repeat(43)}`;

const someSession = { user: { id: USER_ID }, session: { id: "s1" } } as Awaited<
  ReturnType<typeof requireSession>
>;

const someToken: ApiToken = {
  id: "t1",
  name: "App",
  prefix: "kairo_aaaaa",
  scope: "read",
  createdAt: new Date(),
  lastUsedAt: null,
};

const NOT_FOUND = { ok: false, errors: { id: ["Token não encontrado."] } };

const calls = [
  ["getApiTokens", "listApiTokens", () => getApiTokens()],
  ["createApiToken", "createApiToken", () => createApiToken({ name: "App" })],
  ["revokeApiToken", "revokeApiToken", () => revokeApiToken("t1")],
] as const;

describe("actions de tokens de API", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(requireSession).mockResolvedValue(someSession);
    vi.mocked(service.listApiTokens).mockResolvedValue([someToken]);
    vi.mocked(service.createApiToken).mockResolvedValue({
      token: TOKEN,
      apiToken: someToken,
    });
    vi.mocked(service.revokeApiToken).mockResolvedValue(true);
  });

  // CA8: sem sessão, nenhuma action chega ao serviço.
  it.each(calls)(
    "%s sem sessão lança e não chama o serviço",
    async (_name, serviceName, call) => {
      vi.mocked(requireSession).mockRejectedValue(new Error("Não autenticado"));

      await expect(call()).rejects.toThrow("Não autenticado");

      expect(service[serviceName]).not.toHaveBeenCalled();
      expect(refresh).not.toHaveBeenCalled();
    },
  );

  it("getApiTokens lista os tokens do usuário da sessão sem chamar refresh", async () => {
    expect(await getApiTokens()).toEqual({ ok: true, data: [someToken] });

    expect(service.listApiTokens).toHaveBeenCalledWith(USER_ID);
    expect(refresh).not.toHaveBeenCalled();
  });

  // CA1: só a criação devolve o token inteiro.
  it("createApiToken cria com o nome sem espaços nas pontas e devolve o token", async () => {
    expect(await createApiToken({ name: "  App  " })).toEqual({
      ok: true,
      data: { token: TOKEN, apiToken: someToken },
    });

    expect(service.createApiToken).toHaveBeenCalledWith(USER_ID, {
      name: "App",
      scope: "read",
    });
    expect(refresh).toHaveBeenCalledOnce();
  });

  // SPEC-121, CA2: o escopo validado chega ao serviço; um escopo inválido não cria token.
  it("createApiToken repassa o escopo read_complete ao serviço", async () => {
    await createApiToken({ name: "App", scope: "read_complete" });

    expect(service.createApiToken).toHaveBeenCalledWith(USER_ID, {
      name: "App",
      scope: "read_complete",
    });
  });

  it("createApiToken recusa escopo inválido no campo scope", async () => {
    const result = await createApiToken({
      name: "App",
      scope: "write" as "read",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.errors)).toEqual(["scope"]);
    expect(service.createApiToken).not.toHaveBeenCalled();
  });

  // CA3: nome inválido não cria token.
  it.each([[""], ["   "], ["a".repeat(51)]])(
    "createApiToken recusa o nome %j no campo name",
    async (name) => {
      const result = await createApiToken({ name });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(Object.keys(result.errors)).toEqual(["name"]);
      expect(service.createApiToken).not.toHaveBeenCalled();
      expect(refresh).not.toHaveBeenCalled();
    },
  );

  it("revokeApiToken revoga o token do usuário da sessão e chama refresh", async () => {
    expect(await revokeApiToken("t1")).toEqual({
      ok: true,
      data: { id: "t1" },
    });

    expect(service.revokeApiToken).toHaveBeenCalledWith(USER_ID, "t1");
    expect(refresh).toHaveBeenCalledOnce();
  });

  // CA7: token já revogado, inexistente ou de outro usuário.
  it("revokeApiToken responde Token não encontrado. quando o serviço não revoga", async () => {
    vi.mocked(service.revokeApiToken).mockResolvedValue(false);

    expect(await revokeApiToken("t1")).toEqual(NOT_FOUND);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("revokeApiToken com id vazio responde Token não encontrado. sem chamar o serviço", async () => {
    expect(await revokeApiToken("")).toEqual(NOT_FOUND);
    expect(service.revokeApiToken).not.toHaveBeenCalled();
  });
});
