// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { startReminderScheduler } from "@/lib/reminders/scheduler";

import { onRequestError, register } from "./instrumentation";

vi.mock("@/lib/reminders/scheduler", () => ({
  startReminderScheduler: vi.fn(() => () => {}),
}));

type Context = Parameters<typeof onRequestError>[2];

const context: Context = {
  routerKind: "App Router",
  routePath: "/events/[id]",
  routeType: "render",
  renderSource: "server-rendering",
  revalidateReason: undefined,
};

function captureStderr() {
  return vi.spyOn(process.stderr, "write").mockImplementation(() => true);
}

describe("onRequestError", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("registra request.error com a rota e sem cabeçalhos, cookies nem query", async () => {
    const write = captureStderr();
    const error = Object.assign(new Error("Evento não encontrado"), {
      digest: "123",
    });

    await onRequestError(
      error,
      {
        path: "/events/3f2a?token=segredo-da-query",
        method: "GET",
        headers: {
          cookie: "better-auth.session_token=segredo-do-cookie",
          authorization: "Basic segredo-do-cabecalho",
        },
      },
      context,
    );

    expect(write).toHaveBeenCalledTimes(1);
    const line = String(write.mock.calls[0][0]);
    const entry = JSON.parse(line);

    expect(entry).toMatchObject({
      level: "error",
      event: "request.error",
      name: "Error",
      message: "Evento não encontrado",
      method: "GET",
      path: "/events/3f2a",
      routePath: "/events/[id]",
      routeType: "render",
      digest: "123",
    });
    expect(line).not.toMatch(/segredo|token=|cookie|authorization|headers/i);
  });

  it("deixa o digest de fora quando o erro não tem um", async () => {
    const write = captureStderr();

    await onRequestError(
      "x",
      { path: "/api/tasks", method: "POST", headers: {} },
      { ...context, routePath: "/api/tasks", routeType: "route" },
    );

    const entry = JSON.parse(String(write.mock.calls[0][0]));
    expect(entry).toMatchObject({
      name: "NonError",
      message: "x",
      path: "/api/tasks",
      routeType: "route",
    });
    expect(entry).not.toHaveProperty("digest");
  });

  it("registra render, rota e action, e ignora o proxy, que grava o próprio erro", async () => {
    const write = captureStderr();
    const request = { path: "/tarefas", method: "GET", headers: {} };

    for (const routeType of ["render", "route", "action", "proxy"] as const) {
      await onRequestError(new Error(routeType), request, {
        ...context,
        routeType,
      });
    }

    const types = write.mock.calls.map(
      ([chunk]) => JSON.parse(String(chunk)).routeType,
    );
    expect(types).toEqual(["render", "route", "action"]);
  });

  it("não grava nada no Edge, onde o logger fica fora do pacote (#97)", async () => {
    vi.stubEnv("NEXT_RUNTIME", "edge");
    const write = captureStderr();

    await onRequestError(
      new Error("edge"),
      { path: "/tarefas", method: "GET", headers: {} },
      context,
    );

    expect(write).not.toHaveBeenCalled();
  });
});

// SPEC-26, CA11: o agendador só começa no Node, com as chaves VAPID e sem
// REMINDER_SCHEDULER=off, e uma vez só por processo.
describe("register", () => {
  const globalForScheduler = globalThis as unknown as {
    kairoReminderScheduler?: () => void;
  };

  function withVapid() {
    vi.stubEnv("VAPID_PUBLIC_KEY", "publica");
    vi.stubEnv("VAPID_PRIVATE_KEY", "privada");
    vi.stubEnv("VAPID_SUBJECT", "mailto:eu@exemplo.com");
  }

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.mocked(startReminderScheduler).mockClear();
    delete globalForScheduler.kairoReminderScheduler;
  });

  it("inicia o agendador no Node com as chaves configuradas, uma vez só", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    withVapid();

    await register();
    await register();

    expect(startReminderScheduler).toHaveBeenCalledTimes(1);
  });

  it("não inicia no Edge, sem as chaves nem com REMINDER_SCHEDULER=off", async () => {
    vi.stubEnv("NEXT_RUNTIME", "edge");
    withVapid();
    await register();

    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("REMINDER_SCHEDULER", "off");
    await register();

    vi.stubEnv("REMINDER_SCHEDULER", "");
    vi.stubEnv("VAPID_PRIVATE_KEY", "");
    await register();

    expect(startReminderScheduler).not.toHaveBeenCalled();
  });
});
