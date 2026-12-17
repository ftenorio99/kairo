// @vitest-environment node
import { NextRequest } from "next/server";
// A doc do Next 16 cita unstable_doesProxyMatch, mas a 16.4 só exporta o nome antigo.
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getSession } from "@/lib/auth/session";

import { config, decide, proxy } from "./proxy";

vi.mock("@/lib/auth/session", () => ({ getSession: vi.fn() }));

const someSession = { user: { id: "u1" }, session: { id: "s1" } } as Awaited<
  ReturnType<typeof getSession>
>;

describe("decide", () => {
  it("manda para /login quem abre uma página sem sessão", () => {
    expect(decide("/", false)).toEqual({ action: "redirect", to: "/login" });
    expect(decide("/tarefas", false)).toEqual({
      action: "redirect",
      to: "/login",
    });
  });

  it("responde 401 em /api sem sessão", () => {
    expect(decide("/api/tarefas", false)).toEqual({ action: "unauthorized" });
  });

  it("deixa abrir /login sem sessão e manda para / quem já está logado", () => {
    expect(decide("/login", false)).toEqual({ action: "next" });
    expect(decide("/login", true)).toEqual({ action: "redirect", to: "/" });
  });

  it("deixa passar quem tem sessão", () => {
    expect(decide("/", true)).toEqual({ action: "next" });
    expect(decide("/api/tarefas", true)).toEqual({ action: "next" });
  });
});

describe("proxy", () => {
  beforeEach(() => {
    vi.mocked(getSession).mockReset();
  });

  it("redireciona (307) para /login sem sessão", async () => {
    vi.mocked(getSession).mockResolvedValue(null);

    const response = await proxy(new NextRequest("http://localhost:3000/"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/login",
    );
  });

  it("responde 401 JSON em /api sem sessão", async () => {
    vi.mocked(getSession).mockResolvedValue(null);

    const response = await proxy(
      new NextRequest("http://localhost:3000/api/tarefas"),
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "unauthorized" });
  });

  it("redireciona para / quem está logado e abre /login", async () => {
    vi.mocked(getSession).mockResolvedValue(someSession);

    const response = await proxy(
      new NextRequest("http://localhost:3000/login"),
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost:3000/");
  });
});

describe("proxy com erro", () => {
  beforeEach(() => {
    vi.mocked(getSession).mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function captureStderr() {
    return vi.spyOn(process.stderr, "write").mockImplementation(() => true);
  }

  it("grava request.error do proxy e relança o mesmo erro quando o getSession falha", async () => {
    const write = captureStderr();
    const failure = new Error("Failed to get session");
    vi.mocked(getSession).mockRejectedValue(failure);

    await expect(
      proxy(new NextRequest("http://localhost:3000/tarefas?lista=l1")),
    ).rejects.toBe(failure);

    expect(write).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(write.mock.calls[0][0]))).toMatchObject({
      level: "error",
      event: "request.error",
      message: "Failed to get session",
      method: "GET",
      path: "/tarefas",
      routePath: "/proxy",
      routeType: "proxy",
    });
  });

  it("não grava cookies, authorization nem a query da requisição", async () => {
    const write = captureStderr();
    vi.mocked(getSession).mockRejectedValue(new Error("banco fora do ar"));

    await expect(
      proxy(
        new NextRequest(
          "http://localhost:3000/api/tarefas?token=segredo-da-query",
          {
            method: "POST",
            headers: {
              cookie: "better-auth.session_token=segredo-do-cookie",
              authorization: "Basic segredo-do-cabecalho",
            },
          },
        ),
      ),
    ).rejects.toThrow("banco fora do ar");

    const line = String(write.mock.calls[0][0]);
    expect(JSON.parse(line)).toMatchObject({
      method: "POST",
      path: "/api/tarefas",
    });
    expect(line).not.toMatch(/segredo|token=|cookie|authorization/i);
  });

  it("não grava nada quando o proxy responde sem erro", async () => {
    const write = captureStderr();
    vi.mocked(getSession).mockResolvedValue(null);

    await proxy(new NextRequest("http://localhost:3000/"));
    await proxy(new NextRequest("http://localhost:3000/api/tarefas"));
    vi.mocked(getSession).mockResolvedValue(someSession);
    await proxy(new NextRequest("http://localhost:3000/tarefas"));

    expect(write).not.toHaveBeenCalled();
  });
});

describe("matcher", () => {
  const matches = (url: string) =>
    unstable_doesMiddlewareMatch({ config, url });

  it("cobre as páginas e as APIs do app", () => {
    expect(matches("/")).toBe(true);
    expect(matches("/login")).toBe(true);
    expect(matches("/api/tarefas")).toBe(true);
    expect(matches("/api/authx")).toBe(true);
  });

  it("deixa de fora o Better Auth, o healthcheck e os estáticos", () => {
    expect(matches("/api/auth/sign-in/email")).toBe(false);
    expect(matches("/api/health")).toBe(false);
    expect(matches("/_next/static/chunk.js")).toBe(false);
    expect(matches("/_next/image")).toBe(false);
    expect(matches("/favicon.ico")).toBe(false);
    expect(matches("/apple-icon.png")).toBe(false);
  });

  // SPEC-70, CA2: a API de leitura se autentica por token em cada rota (ADR 0016).
  it("deixa de fora a API de leitura em /api/v1", () => {
    expect(matches("/api/v1")).toBe(false);
    expect(matches("/api/v1/tarefas")).toBe(false);
    expect(matches("/api/v1/listas")).toBe(false);
    expect(matches("/api/v1/tarefas?desde=2026-11-08T10:00:00Z")).toBe(false);
  });

  it("continua cobrindo as outras rotas de /api", () => {
    expect(matches("/api/v1x")).toBe(true);
    expect(matches("/api/v2/tarefas")).toBe(true);
    expect(matches("/api/tarefas")).toBe(true);
    expect(matches("/api/listas")).toBe(true);
  });

  // SPEC-24, CA6: o Chrome busca os arquivos do PWA sem sessão (ADR 0009).
  it("deixa de fora o manifesto, o service worker e os ícones", () => {
    expect(matches("/manifest.webmanifest")).toBe(false);
    expect(matches("/sw.js")).toBe(false);
    expect(matches("/brand/kairo-logo.svg")).toBe(false);
    expect(matches("/icons/kairo-icone-192.png")).toBe(false);
    expect(matches("/icons/kairo-icone-maskable-512.png")).toBe(false);
  });

  it("continua cobrindo caminhos parecidos com os do PWA", () => {
    expect(matches("/iconsx")).toBe(true);
    expect(matches("/sw.json")).toBe(true);
    expect(matches("/manifest.webmanifest.bak")).toBe(true);
    expect(matches("/tarefas/sw.js")).toBe(true);
  });
});
