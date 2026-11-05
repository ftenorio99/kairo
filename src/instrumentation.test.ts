// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

import { onRequestError } from "./instrumentation";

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
  afterEach(() => {
    vi.restoreAllMocks();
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
});
